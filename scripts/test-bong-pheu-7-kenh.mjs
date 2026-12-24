#!/usr/bin/env node
/**
 * scripts/test-bong-pheu-7-kenh.mjs — Cổng kiểm định chạy bóng Phễu 7 kênh + Bộ đi bậc H4 (HS_BONG_PHEU_7_KENH, OZV-2779)
 * và xác nhận đủ 4 điểm QT (#2827/#2833) + đo bậc thang T1/T2/T3 qua 3 lượt khớp sha256 100 phần trăm.
 *
 * Tất định, 0 gọi LLM/mạng thật, dữ liệu ghi cách ly qua test-isolate-data.mjs, 0 ký tự phần trăm.
 */
import './test-isolate-data.mjs';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { BO_CA_CHUAN_H4 } from './do-bac-thang-h4.mjs';
import { danhGiaTepTenPheuH4 } from './bao-cao-bong-pheu-7-kenh.mjs';

const require = createRequire(import.meta.url);

process.env.HS_API_TOKEN = 'test-pheu-h4-token';
process.env.HS_SERVICE_TOKENS = 'erp:k-erp-secret,cong-oz:k-cong-secret';
delete process.env.HS_BONG_PHEU_7_KENH;
delete process.env.HS_BONG_TRI_THUC_E_A;
delete process.env.HS_HO_SO;
delete process.env.HS_KHO_DAP_AN;
delete process.env.HS_CLASSIFY_CACHE;
delete process.env.HS_TRI_THUC_THEO_NGHIA;

const RE_KY_TU_PHAN_TRAM = new RegExp('\\u0025');
const rejRoi = [];
process.on('unhandledRejection', (e) => { rejRoi.push(String(e && e.message)); });

let pass = 0;
let fail = 0;
const check = (ten, dk, chiTiet) => {
  if (dk) { pass += 1; console.log(`PASS ${ten}`); }
  else { fail += 1; console.log(`FAIL ${ten}${chiTiet !== undefined ? ` — ${JSON.stringify(chiTiet).slice(0, 400)}` : ''}`); }
};

// Stub động cơ phân loại, cache và kho đáp án TRƯỚC khi nạp api/classify.js
let fakeClassifyImpl = async () => ({
  status: 'REVIEW',
  results: [{ hs: '84818099', confidence: 75, reason: 'mau thu' }],
  queryUnderstanding: {
    applied: true,
    searchTextVi: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa',
    productFactsVi: { tenHangVi: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa' },
  },
  engine: { name: 'loop', ms: 12 },
});

const classifyMod = require('../lib/classify');
const gocClassify = classifyMod.classify;
classifyMod.classify = (...args) => fakeClassifyImpl(...args);

let fakeCacheHit = null;
const cacheMod = require('../lib/classify-cache');
cacheMod.cacheBat = () => fakeCacheHit !== null;
cacheMod.docCache = async () => fakeCacheHit;
cacheMod.ghiCache = () => {};
cacheMod.donPhienBanCu = () => {};

let fakeKhoHit = null;
const khoMod = require('../lib/kho-dap-an');
khoMod.cheDoKhoDapAn = () => (fakeKhoHit ? 'on' : 'off');
khoMod.traTuKho = async () => (fakeKhoHit ? { hit: true, phanHoi: fakeKhoHit } : { hit: false });
khoMod.soiBong = async () => {};

// Stub các phụ thuộc của api/suggest.js TRƯỚC khi nạp api/suggest.js (0 gọi LLM / mạng thật)
let soLuotSuggestCore = 0;
let fakeSuggestCoreImpl = async ({ description }) => {
  soLuotSuggestCore += 1;
  return {
    code: 200,
    json: {
      status: 'REVIEW',
      suggestions: [{ hsCode: '84818099', confidence: 82, reasoning: 'Van điện từ đóng mở dòng chảy' }],
      queryUnderstanding: {
        applied: true,
        searchTextVi: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa',
        productFactsVi: { tenHangVi: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa' },
      },
      engine: 'llm',
      degraded: false,
      ms: 9,
      _testDescLen: description.length,
    },
  };
};
const suggestCoreMod = require('../lib/suggest-core');
const gocSuggestCore = suggestCoreMod.suggestCore;
suggestCoreMod.suggestCore = (...args) => fakeSuggestCoreImpl(...args);

let fakeSuggestBatchCache = new Map();
const suggestCacheMod = require('../lib/suggest-cache');
const gocGetSuggestCache = suggestCacheMod.getSuggestCache;
const gocSetSuggestCache = suggestCacheMod.setSuggestCache;
suggestCacheMod.getSuggestCache = (desc) => fakeSuggestBatchCache.get(desc) || null;
suggestCacheMod.setSuggestCache = () => {};

const queryUnderstandMod = require('../lib/query-understand');
const gocUnderstandQuery = queryUnderstandMod.understandQuery;
queryUnderstandMod.understandQuery = async (desc) => ({
  applied: false,
  searchText: desc,
  facts: {},
  reason: 'stub',
});

let fakeSuggestCandidatesImpl = async (matchText) => {
  if (matchText.includes('KHONG_UNG_VIEN')) return { candidates: [], ozPrecedents: [] };
  return {
    candidates: [{ hsCode: '84818099', nameVi: 'Loại khác', policyByHs: '', score: 0.9, source: 'stub' }],
    ozPrecedents: [],
  };
};
const suggestCandidatesMod = require('../lib/suggest-candidates');
const gocGetCandidateEvidence = suggestCandidatesMod.getCandidateEvidence;
suggestCandidatesMod.getCandidateEvidence = (...args) => fakeSuggestCandidatesImpl(...args);

let soLuotLlmBatch = 0;
const llmTierMod = require('../lib/llm-tier');
const gocCallLLMJson = llmTierMod.callLLMJson;
llmTierMod.callLLMJson = async () => {
  soLuotLlmBatch += 1;
  return {
    json: {
      suggestions: [
        {
          hsCode: '84818099',
          confidence: 82,
          reasoning: 'Van điện từ đóng mở dòng chảy',
          disambiguationFeatures: [],
          gir: null,
        },
      ],
    },
    model: 'fake-llm-suggest-batch',
  };
};

const classifyHandler = require('../api/classify');
const suggestHandler = require('../api/suggest');
const datasetHandler = require('../api/dataset');
const BONG = require('../lib/tri-thuc/bong-pheu-h4');
const { timTriThucKemCongVaPheu, giuTran8KB, TRAN } = require('../lib/tri-thuc/cua-vao-pheu');
const { diBacPhanLoai, doBacThangH4, chonBuocTatDinh, TRANG_THAI_H4 } = require('../lib/tri-thuc/bo-di-bac');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const inflight = require('../lib/inflight');
const { dataPath } = require('../lib/data-paths');

const TEP_LOG = dataPath(BONG.TEP_SHADOW);
const xoaLog = () => { try { fs.rmSync(TEP_LOG, { force: true }); } catch { /* chưa có */ } };
const docLog = () => (fs.existsSync(TEP_LOG) ? fs.readFileSync(TEP_LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

const goiClassify = async (body, { headers = {}, query = {} } = {}) => {
  const out = { code: 0, json: null, h: {} };
  const res = {
    setHeader(k, v) { out.h[k.toLowerCase()] = v; },
    getHeader(k) { return out.h[k.toLowerCase()]; },
    status(c) { out.code = c; return this; },
    json(o) { out.json = o; return this; },
    end() { return this; },
  };
  await classifyHandler({ method: 'POST', body, headers, query }, res);
  return out;
};

const goiSuggest = async (body, { headers = {}, query = {} } = {}) => {
  const out = { code: 0, json: null, h: {} };
  const res = {
    setHeader(k, v) { out.h[k.toLowerCase()] = v; },
    getHeader(k) { return out.h[k.toLowerCase()]; },
    status(c) { out.code = c; return this; },
    json(o) { out.json = o; return this; },
    end() { return this; },
  };
  await suggestHandler({ method: 'POST', body, headers, query }, res);
  return out;
};

const goiDataset = async (query, headers = {}) => {
  const out = { code: 0, json: null, h: {} };
  const res = {
    setHeader(k, v) { out.h[k.toLowerCase()] = v; },
    getHeader(k) { return out.h[k.toLowerCase()]; },
    status(c) { out.code = c; return this; },
    json(o) { out.json = o; return this; },
    end() { return this; },
  };
  await datasetHandler({ method: 'GET', query, headers }, res);
  return out;
};

const shaBoThoiGian = (obj) => {
  const clone = JSON.parse(JSON.stringify(obj));
  delete clone.ms;
  delete clone.totalMs;
  if (Array.isArray(clone.results)) {
    for (const item of clone.results) {
      if (item && typeof item === 'object') delete item.ms;
    }
  }
  if (clone.phases) {
    delete clone.phases.classifyMs;
    delete clone.phases.ganHoSoMs;
    delete clone.phases.afterEngineMs;
  }
  return crypto.createHash('sha256').update(JSON.stringify(clone)).digest('hex');
};

try {
  // ── 1. Kiểm tra đọc cờ & chống nhầm chữ thường trên Windows process.env ─────────────────────────────────
  check('cờ mặc định (chưa đặt env) là off', BONG.cheDoBongPheu7Kenh() === 'off');
  check('env giả chỉ có hs_bong_pheu_7_kenh chữ thường vẫn bị từ chối (off)', BONG.cheDoBongPheu7Kenh({ hs_bong_pheu_7_kenh: 'shadow' }) === 'off');
  check('env giả đặt HS_BONG_PHEU_7_KENH=on vẫn bị từ chối (chỉ nhận shadow)', BONG.cheDoBongPheu7Kenh({ HS_BONG_PHEU_7_KENH: 'on' }) === 'off');
  check('env giả đặt HS_BONG_PHEU_7_KENH=shadow trả shadow', BONG.cheDoBongPheu7Kenh({ HS_BONG_PHEU_7_KENH: 'shadow' }) === 'shadow');

  // ── 2. Bất biến sha256 đầu ra POST /api/classify: unset == off == shadow (cả ERP và công khai) ───────────
  xoaLog();
  BONG._datDeps({
    timTriThucKemCongVaPheu: async () => ({
      cheDo: 'tri_thuc',
      kichThuoc: 1500,
      congBanChatB0: { trangThaiBanChat: 'DU_MO_TA_CHUAN_HAI_QUAN', tranBacChoPhep: 8 },
      ungVienPheu7Kenh: { dsMaNhom4: ['8481', '8482'], soNhom4UngVien: 2, soNhomMoRongDoThi: 0 },
      ketLuanBiPheuThuThach: { maCu: '84818099', nhom4Cu: '8481', nhom4CanhTranh: ['8482'] },
    }),
    diBacPhanLoai: async () => ({
      trangThai: 'CHOT',
      maChot: '84818099',
      bacDaChungMinh: 8,
      kiemVet: { dat: true },
      vet: [{ bac: 4, chon: 'bieu:8481' }, { bac: 8, chon: 'bieu:84818099' }],
      canFallbackDongCoCu: false,
    }),
  });
  const bodyMau = { tenHang: '6V微型电磁阀', nameZh: '6V微型电磁阀', specs: '24V DC' };
  const hdrErp = { authorization: 'Bearer k-erp-secret' };

  delete process.env.HS_BONG_PHEU_7_KENH;
  const rUnsetErp = await goiClassify(bodyMau, { headers: hdrErp });
  const rUnsetPub = await goiClassify(bodyMau);
  await BONG.choNenXong();
  check('khi cờ chưa đặt: trả 200 và không ghi dòng shadow nào', rUnsetErp.code === 200 && rUnsetPub.code === 200 && docLog().length === 0, docLog().length);

  process.env.HS_BONG_PHEU_7_KENH = 'off';
  const rOffErp = await goiClassify(bodyMau, { headers: hdrErp });
  const rOffPub = await goiClassify(bodyMau);
  await BONG.choNenXong();
  const hUnsetErp = shaBoThoiGian(rUnsetErp.json);
  const hOffErp = shaBoThoiGian(rOffErp.json);
  const hUnsetPub = shaBoThoiGian(rUnsetPub.json);
  const hOffPub = shaBoThoiGian(rOffPub.json);
  check(`OFF == unset byte-for-byte sha256 (ERP ${hOffErp.slice(0, 12)}, công khai ${hOffPub.slice(0, 12)}) và 0 dòng log`,
    hOffErp === hUnsetErp && hOffPub === hUnsetPub && docLog().length === 0, { hUnsetErp, hOffErp, n: docLog().length });

  process.env.HS_BONG_PHEU_7_KENH = 'shadow';
  const rShErp = await goiClassify(bodyMau, { headers: hdrErp });
  const rShPub = await goiClassify(bodyMau);
  await BONG.choNenXong();
  const hShErp = shaBoThoiGian(rShErp.json);
  const hShPub = shaBoThoiGian(rShPub.json);
  check(`shadow == OFF byte-for-byte sha256 (ERP ${hShErp.slice(0, 12)}, công khai ${hShPub.slice(0, 12)})`,
    hShErp === hUnsetErp && hShPub === hUnsetPub, { hUnsetErp, hShErp, hUnsetPub, hShPub });
  const log2 = docLog();
  check('chế độ shadow ghi đúng 2 dòng (1 erp + 1 cong-khai) đủ số đo phễu + H4 và chiPhiLlm=0',
    log2.length === 2
      && log2[0].benGoi === 'erp' && log2[1].benGoi === 'cong-khai'
      && log2.every((r) => r.boQua === null && r.ok === true && r.tranBacB0 === 8 && r.h4TrangThai === 'CHOT'
        && r.h4KiemVetDat === true && r.ketLuanBiPheuThuThach === true && r.khopNhomPheu === true
        && r.chiPhiLlm?.soLuot === 0 && r.chiPhiLlm?.usd === 0),
    log2);

  // ── 3. Luật L5: KHÔNG chặn đường trả lời + không đếm inflight + trần 2+50 (qua-tai) + dang-tat + bắt lỗi ──
  xoaLog();
  inflight.reset();
  let moCong = () => {};
  let dangChayStub = 0;
  let dinhStub = 0;
  const congTre = new Promise((r) => { moCong = r; });
  BONG._datDeps({
    timTriThucKemCongVaPheu: async () => {
      dangChayStub += 1;
      dinhStub = Math.max(dinhStub, dangChayStub);
      try {
        await congTre;
        return { cheDo: 'tri_thuc', kichThuoc: 900, congBanChatB0: { tranBacChoPhep: 4 }, ungVienPheu7Kenh: { dsMaNhom4: ['8481'], soNhom4UngVien: 1 } };
      } finally {
        dangChayStub -= 1;
      }
    },
    diBacPhanLoai: async () => ({
      trangThai: 'DUNG_HOI',
      lyDoDung: 'DUNG_TRAN_4_SO_BUOC_0',
      bacDaChungMinh: 4,
      vet: [{ bac: 4, chon: 'bieu:8481' }],
      kiemVet: { dat: true },
    }),
  });

  const t0 = Date.now();
  const rNhanh = await goiClassify(bodyMau, { headers: hdrErp });
  const msTra = Date.now() - t0;
  check('L5 không chặn: POST /api/classify trả 200 trong < 100 ms khi bóng treo vô hạn, inflight=0',
    rNhanh.code === 200 && msTra < 100 && docLog().length === 0 && inflight.soDangChay() === 0 && (BONG.trangThaiNen().dangChay + BONG.trangThaiNen().cho) === 1,
    { msTra, logLen: docLog().length, inflight: inflight.soDangChay(), nen: BONG.trangThaiNen() });

  const tongBom = BONG.NEN_TOI_DA + BONG.NEN_HANG_CHO + 3;
  for (let i = 1; i < tongBom; i += 1) {
    BONG.xepBongPheuH4(bodyMau, rNhanh.json, { caller: 'cong-oz', noiBo: false });
  }
  const logQuaTai = docLog();
  check('L5 trần 2+50: 3 lượt tràn hàng bị bỏ ngay với boQua="qua-tai" và benGoi="cong-oz"',
    logQuaTai.length === 3 && logQuaTai.every((r) => r.boQua === 'qua-tai' && r.benGoi === 'cong-oz'),
    { n: logQuaTai.length, mau: logQuaTai[0] });

  moCong();
  await BONG.choNenXong();
  const logSauXa = docLog();
  check('L5 sau khi xả hàng: 52 dòng chạy thật + 3 dòng qua-tai, đỉnh đồng thời <= 2, hàng nền về 0',
    logSauXa.filter((r) => r.boQua === null && r.ok === true).length === 52
      && logSauXa.filter((r) => r.boQua === 'qua-tai').length === 3
      && dinhStub <= BONG.NEN_TOI_DA
      && BONG.trangThaiNen().dangChay === 0 && BONG.trangThaiNen().cho === 0,
    { tong: logSauXa.length, dinhStub, nen: BONG.trangThaiNen() });

  xoaLog();
  inflight.datDangXa(true);
  const kqDangTat = BONG.xepBongPheuH4(bodyMau, rNhanh.json, { caller: 'erp', noiBo: true });
  inflight.reset();
  const logDangTat = docLog();
  check('L5 tắt êm: khi inflight.laDangXa()=true thì không nhận việc mới và ghi boQua="dang-tat"',
    kqDangTat === false && logDangTat.length === 1 && logDangTat[0].boQua === 'dang-tat' && logDangTat[0].benGoi === 'erp',
    logDangTat);

  xoaLog();
  BONG._datDeps({ timTriThucKemCongVaPheu: () => { throw new Error('LOI_DONG_BO_PHEU'); } });
  BONG.xepBongPheuH4(bodyMau, rNhanh.json, { caller: 'erp' });
  await BONG.choNenXong();
  BONG._datDeps({ timTriThucKemCongVaPheu: async () => { throw new Error('LOI_ASYNC_PHEU'); } });
  BONG.xepBongPheuH4(bodyMau, rNhanh.json, { caller: 'erp' });
  await BONG.choNenXong();
  const logLoi = docLog();
  check('L5 chịu lỗi: ném đồng bộ & reject không lọt unhandledRejection và đều ghi ok=false + mã lỗi',
    rejRoi.length === 0 && logLoi.length === 2 && logLoi.every((r) => r.ok === false && /^LOI_/.test(r.loi || '')),
    { rejRoi, logLoi });

  // ── 4. Đủ lý do bỏ qua qua POST /api/classify: kho-dap-an, cache, debug-holdout x2, qua-gio, thieu-ten-vi ──
  xoaLog();
  BONG._datDeps({
    timTriThucKemCongVaPheu: async () => ({ cheDo: 'tri_thuc', kichThuoc: 500, ungVienPheu7Kenh: { dsMaNhom4: ['8481'], soNhom4UngVien: 1 } }),
    diBacPhanLoai: async () => ({ trangThai: 'DUNG_HOI', lyDoDung: 'DUNG_TRAN_4_SO_BUOC_0', bacDaChungMinh: 4, vet: [{ bac: 4, chon: 'bieu:8481' }], kiemVet: { dat: true } }),
  });

  fakeKhoHit = { status: 'REVIEW', results: [{ hs: '39269099', confidence: 90 }] };
  await goiClassify(bodyMau, { headers: hdrErp });
  fakeKhoHit = null;

  fakeCacheHit = { status: 'REVIEW', results: [{ hs: '84818099', confidence: 85 }] };
  await goiClassify(bodyMau, { headers: hdrErp });
  fakeCacheHit = null;

  await goiClassify({ ...bodyMau, debug: true }, { headers: hdrErp });
  await goiClassify(bodyMau, { headers: { 'x-oz-eval-holdout': '1' } });

  const gocClassifyStub = fakeClassifyImpl;
  fakeClassifyImpl = () => new Promise((r) => {
    setTimeout(() => r({ status: 'REVIEW', results: [{ hs: '84818099' }], queryUnderstanding: { applied: true, searchTextVi: 'Van điện từ 6V' } }), 90);
  });
  const gocTran = classifyHandler._tranMsToiDa();
  classifyHandler._setTranMsToiDa(30);
  process.env.HS_CLASSIFY_TRAN_MS = '30';
  const rQuaGio = await goiClassify(bodyMau, { headers: hdrErp });
  await new Promise((r) => setTimeout(r, 130));
  delete process.env.HS_CLASSIFY_TRAN_MS;
  classifyHandler._setTranMsToiDa(gocTran);
  fakeClassifyImpl = gocClassifyStub;

  fakeClassifyImpl = async () => ({
    status: 'NEEDS_EXPERT',
    results: [],
    queryUnderstanding: { applied: false, searchTextVi: null, productFactsVi: {} },
  });
  await goiClassify({ tenHang: '6V微型电磁阀', nameZh: '6V微型电磁阀' }, { headers: hdrErp });
  fakeClassifyImpl = gocClassifyStub;

  await BONG.choNenXong();
  const dsBoQua = docLog().map((r) => r.boQua);
  check('L5 đủ lý do bỏ qua (kho-dap-an, cache, debug-holdout x2, qua-gio không ghi lặp, thieu-ten-vi)',
    rQuaGio.code === 503
      && JSON.stringify(dsBoQua) === JSON.stringify(['kho-dap-an', 'cache', 'debug-holdout', 'debug-holdout', 'qua-gio', 'thieu-ten-vi']),
    { code: rQuaGio.code, dsBoQua });

  // ── 5. Kiểm tra riêng tư tuyệt đối: không lộ tên hàng, chữ Hán hay token trong tệp JSONL ──────────────────
  xoaLog();
  const biMatTen = 'KHACH_RIENG_TU_PHEU_999';
  const biMatHan = '微型电磁阀秘密';
  BONG.xepBongPheuH4(
    { tenHang: `${biMatTen} ${biMatHan}`, nameZh: biMatHan },
    { status: 'REVIEW', results: [{ hs: '84818099' }], queryUnderstanding: { applied: true, searchTextVi: `Van điện từ ${biMatTen}` } },
    { caller: 'ten-la-khong-hop-le:secret-token-xyz', noiBo: false },
  );
  await BONG.choNenXong();
  const thoLog = fs.readFileSync(TEP_LOG, 'utf8');
  const dongRiengTu = docLog()[0];
  check('riêng tư tuyệt đối: 0 tên hàng khách, 0 chữ Hán, 0 token; caller lạ quy về "khac", chỉ khoá danh sách trắng',
    !thoLog.includes(biMatTen)
      && !thoLog.includes(biMatHan)
      && !thoLog.includes('secret-token')
      && !thoLog.includes('k-erp-secret')
      && dongRiengTu.benGoi === 'khac'
      && Object.keys(dongRiengTu).every((k) => BONG.KHOA_CHAY.includes(k)),
    { thoLog: thoLog.slice(0, 300) });


  // ── 6. Cửa quản trị GET /api/dataset?resource=bong_pheu_7_kenh ───────────────────────────────────────────
  const a401 = await goiDataset({ resource: 'bong_pheu_7_kenh' });
  const a400Ngay = await goiDataset({ resource: 'bong_pheu_7_kenh', tu: '07-12-2026' }, { authorization: 'Bearer test-pheu-h4-token' });
  const a400BenGoi = await goiDataset({ resource: 'bong_pheu_7_kenh', benGoi: 'erp;rm' }, { authorization: 'Bearer test-pheu-h4-token' });
  const a400Endpoint = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'khong_hop_le' }, { authorization: 'Bearer test-pheu-h4-token' });
  const a400EndpointRong = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'suggest,' }, { authorization: 'Bearer test-pheu-h4-token' });
  const a400EndpointDai = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: `${'classify,'.repeat(15)}classify` }, { authorization: 'Bearer test-pheu-h4-token' });
  const a200 = await goiDataset({ resource: 'bong_pheu_7_kenh' }, { authorization: 'Bearer test-pheu-h4-token' });
  const a200EpClassify = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'CLASSIFY, classify' }, { authorization: 'Bearer test-pheu-h4-token' });
  const a200EpSuggest = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'suggest,suggest_batch' }, { authorization: 'Bearer test-pheu-h4-token' });
  check('cửa admin bong_pheu_7_kenh: 401 không khoá, 400 sai ngày/benGoi/endpoint, 200 kèm Cache-Control: no-store, lọc endpoint và đủ trường báo cáo',
    a401.code === 401
      && a400Ngay.code === 400
      && a400BenGoi.code === 400
      && a400Endpoint.code === 400
      && a400Endpoint.json?.error === 'DAU_VAO_SAI'
      && a400EndpointRong.code === 400
      && a400EndpointDai.code === 400
      && a200.code === 200
      && a200.h['cache-control'] === 'no-store'
      && a200.json?.daCoDuLieu === true
      && a200.json?.soDong === 1
      && a200.json?.soLuotChay === 1
      && a200EpClassify.code === 200
      && a200EpClassify.json?.soDong === 1
      && a200EpClassify.json?.boLoc?.endpoint === 'classify'
      && a200EpClassify.json?.theoEndpoint?.classify === 1
      && a200EpSuggest.code === 200
      && a200EpSuggest.json?.soDong === 0
      && a200EpSuggest.json?.boLoc?.endpoint === 'suggest,suggest_batch'
      && typeof a200.json?.boQuaTheoLyDo === 'object'
      && typeof a200.json?.phanBoTranBacB0 === 'object'
      && typeof a200.json?.phanBoTrangThaiH4 === 'object'
      && typeof a200.json?.soKetLuanBiPheuThuThach === 'number'
      && typeof a200.json?.soChot8SoKiemVetDat === 'number'
      && typeof a200.json?.soTraiNhomH4 === 'number'
      && a200.json?.tyLeKhopNhomPheu === 1
      && a200.json?.kichThuocPheuMax === 500
      && a200.json?.chiPhiLlm?.soLuot === 0
      && !RE_KY_TU_PHAN_TRAM.test(JSON.stringify(a200.json)),
    { c401: a401.code, c400: [a400Ngay.code, a400BenGoi.code, a400Endpoint.code, a400EndpointRong.code, a400EndpointDai.code], c200: a200.code, epC: a200EpClassify.json?.boLoc, epS: a200EpSuggest.json?.boLoc });

  xoaLog();
  const aRong = await goiDataset({ resource: 'bong_pheu_7_kenh' }, { authorization: 'Bearer test-pheu-h4-token' });
  check('L6 khi chưa có tệp số đo: daCoDuLieu=false, soDong=0, tyLeKhopNhomPheu=null',
    aRong.code === 200 && aRong.json?.daCoDuLieu === false && aRong.json?.soDong === 0 && aRong.json?.tyLeKhopNhomPheu === null,
    aRong.json);

  // ── 7. Kiểm chứng 4 điểm QT + chạy thật qua timTriThucKemCongVaPheu & diBacPhanLoai ─────────────────────
  BONG._datDeps({});
  // Dùng một mục còn chốt mà vết chưa đạt: mục đã đạt kiểm vết thì phễu không thu hồi kết luận, mục đã bị bác thì không còn kết luận.
  const rThuThach = await timTriThucKemCongVaPheu('Đầu nối giảm nhanh bằng nhựa', { kemPheu7Kenh: true });
  check('QT Điểm 3: timTriThucKemCongVaPheu thu hồi ketLuan khi phễu có nhóm cạnh tranh và gắn ketLuanBiPheuThuThach',
    !rThuThach.ketLuan && rThuThach.ketLuanBiPheuThuThach?.maCu === '39174000' && rThuThach.kichThuoc <= TRAN);

  const rTran8 = giuTran8KB({
    cheDo: 'tri_thuc',
    cum: [],
    thucThe: [{ id: 't:1', ten: 'x'.repeat(200) }],
    cau: [{ id: 'c:1', nguyenVan: 'y'.repeat(200) }],
    ketLuan: {
      ma: '39269099',
      canCu: Array.from({ length: 12 }, (_, i) => ({ id: `bieu:3926#${i}`, cau: 'c'.repeat(620) })),
    },
    ungVienPheu7Kenh: { dsMaNhom4: Array.from({ length: 16 }, (_, i) => String(8400 + i)), soNhom4UngVien: 16 },
    huongDan: 'h'.repeat(600),
  });
  check('QT Điểm 4: giuTran8KB bảo vệ ungVienPheu7Kenh tới mức cực đoan (8 nhóm + daCatBot=true) và <= 8192 B',
    Buffer.byteLength(JSON.stringify(rTran8)) <= TRAN
      && rTran8.ungVienPheu7Kenh?.dsMaNhom4?.length === 8
      && rTran8.ungVienPheu7Kenh?.daCatBot === true
      && (rTran8.daCatBotTran8KB || []).includes('ungVienPheu7Kenh'));

  const ds10 = ['8413', '8414', '8419', '8421', '8424', '8481', '8482', '8483', '8484', '8485'];
  const kqDiem1 = await diBacPhanLoai(
    { tenHang: 'Van điện từ 6V', ungVien4: ds10 },
    {
      dauBangBac4: true,
      boQuaKetLuanCuaA: true,
      kemRuiRo: false,
      chonBuoc: async (goi, ctx) => {
        if (goi.bac === '4 số' && ctx.vongBang === 2) {
          return { quyetDinh: 'CHON', chon: 'bieu:8481', trich: [{ id: 'bieu:8481', cau: chu('bieu:8481') }] };
        }
        if (goi.bac === '4 số') return { quyetDinh: 'DUNG_HOI', thieu: ['chon_nhom_4'], lyDo: 'Chưa đủ dữ kiện.' };
        return chonBuocTatDinh(goi, ctx);
      },
    },
  );
  check('QT Điểm 1: bảng 1 DUNG_HOI + bảng 2 CHON -> DUNG_HOI_DAU_BANG_BAC_4 với đủ ungVienConSong',
    kqDiem1.trangThai === TRANG_THAI_H4.DUNG_HOI
      && kqDiem1.lyDoDung === 'DUNG_HOI_DAU_BANG_BAC_4'
      && Array.isArray(kqDiem1.ungVienConSong)
      && kqDiem1.ungVienConSong.includes('8481')
      && kqDiem1.ungVienConSong.includes('8413'));

  const kqDiem2 = await diBacPhanLoai(
    { tenHang: 'Tấm đệm ngồi' },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      hieuHangBuoc0: () => ({
        tranBacChoPhep: 4,
        choPhepTimUngVien: true,
        cauTruyVanCuaA: 'tấm đệm ngồi',
        cauHoiBoSung: [{ khoa: 'chatLieu', noiDung: 'Chất liệu chính của sản phẩm là gì?' }],
      }),
      hopNhatUngVien4So: async () => ({ dungTaiBuoc0: false, ungVien4So: [{ ma4: '9404', diemUuTien: 90 }] }),
    },
  );
  check('QT Điểm 2: tranBacChoPhep=4 dừng đúng bậc 4 (DUNG_TRAN_4_SO_BUOC_0, bacDaChungMinh=4)',
    kqDiem2.trangThai === TRANG_THAI_H4.DUNG_HOI
      && kqDiem2.lyDoDung === 'DUNG_TRAN_4_SO_BUOC_0'
      && kqDiem2.bacDaChungMinh === 4
      && kqDiem2.vet.length === 1);

  // ── 8. Chạy đối chứng script --tep-ten (mô phỏng ten50.txt) + doBacThangH4 3 lượt ───────────────────────────
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pheu-h4-ten-'));
  const tepMau = path.join(tmpDir, 'ten-mau.txt');
  fs.writeFileSync(tepMau, [
    'Phụ kiện hàng mẫu',
    'chất tẩy rửa',
    'tấm lót chống trượt 500x300mm',
    'Van điện từ đóng mở đường ống nước sinh hoạt bằng nhựa PVC',
    'Móng tay giả',
  ].join('\n'), 'utf8');
  try {
    const bcMau = await danhGiaTepTenPheuH4(tepMau);
    check('bao-cao-bong-pheu-7-kenh --tep-ten: chạy 5 mẫu thật 0 LLM, vuot8Kb=0, đủ phân bổ B0/H4',
      bcMau.tong === 5
        && bcMau.vuot8Kb === 0
        && bcMau.chiPhiLlm.soLuot === 0
        && (bcMau.phanBoTranBacB0['0'] || 0) >= 1
        && (bcMau.phanBoTranBacB0['2'] || 0) >= 1
        && (bcMau.phanBoTranBacB0['4'] || 0) >= 1
        && (bcMau.phanBoTranBacB0['8'] || 0) >= 1
        && !RE_KY_TU_PHAN_TRAM.test(JSON.stringify(bcMau)),
      bcMau);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const baoCaoH4 = await doBacThangH4(BO_CA_CHUAN_H4, { soLuot: 3, goiDu: true, kemRuiRo: false });
  check(`doBacThangH4 bộ mẫu bậc thang (${baoCaoH4.tongCa} ca x 3 lượt): T1.sai=0, T2.sai=0, T3.sai=0, khớp sha 100 phần trăm`,
    baoCaoH4.thongKe.T1.sai === 0
      && baoCaoH4.thongKe.T2.sai === 0
      && baoCaoH4.thongKe.T3.sai === 0
      && baoCaoH4.khopBaLuotTatCa === true
      && baoCaoH4.datCongH4 === true
      && !RE_KY_TU_PHAN_TRAM.test(JSON.stringify(baoCaoH4)),
    baoCaoH4.thongKe);

  // ── 9. Chạy bóng HS_BONG_PHEU_7_KENH trên POST /api/suggest (đơn lẻ + batch): bất biến SHA-256 & 0 LLM thêm ──
  check('chuanEndpoint chuẩn hoá đúng classify, suggest, suggest_batch và mặc định về classify',
    BONG.chuanEndpoint('classify') === 'classify'
      && BONG.chuanEndpoint('suggest') === 'suggest'
      && BONG.chuanEndpoint('SUGGEST_BATCH') === 'suggest_batch'
      && BONG.chuanEndpoint('') === 'classify'
      && BONG.chuanEndpoint(null) === 'classify'
      && BONG.chuanEndpoint('la-khong-hop-le') === 'classify');

  xoaLog();
  BONG._datDeps({
    timTriThucKemCongVaPheu: async () => ({
      cheDo: 'tri_thuc',
      kichThuoc: 1420,
      congBanChatB0: { trangThaiBanChat: 'DU_MO_TA_CHUAN_HAI_QUAN', tranBacChoPhep: 8 },
      ungVienPheu7Kenh: { dsMaNhom4: ['8481', '8482'], soNhom4UngVien: 2, soNhomMoRongDoThi: 0 },
      ketLuanBiPheuThuThach: { maCu: '84818099', nhom4Cu: '8481', nhom4CanhTranh: ['8482'] },
    }),
    diBacPhanLoai: async () => ({
      trangThai: 'CHOT',
      maChot: '84818099',
      bacDaChungMinh: 8,
      kiemVet: { dat: true },
      vet: [{ bac: 4, chon: 'bieu:8481' }, { bac: 8, chon: 'bieu:84818099' }],
      canFallbackDongCoCu: false,
    }),
  });

  const suggestBodyDon = {
    description: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa',
    facts: { chatLieu: 'nhựa', congDung: 'đóng mở đường ống nước' },
  };
  const suggestBodyLo = {
    items: [
      { id: 'b1', description: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa' },
      { id: 'b2', description: 'Mặt hàng KHONG_UNG_VIEN để thử nhánh trống' },
    ],
  };

  fakeSuggestBatchCache = new Map();
  delete process.env.HS_BONG_PHEU_7_KENH;
  soLuotSuggestCore = 0;
  soLuotLlmBatch = 0;
  const sUnsetDonErp = await goiSuggest(suggestBodyDon, { headers: hdrErp });
  const sUnsetDonPub = await goiSuggest(suggestBodyDon);
  const sUnsetLoErp = await goiSuggest(suggestBodyLo, { headers: hdrErp });
  await BONG.choNenXong();
  const demUnset = { core: soLuotSuggestCore, llmBatch: soLuotLlmBatch, log: docLog().length };

  process.env.HS_BONG_PHEU_7_KENH = 'off';
  soLuotSuggestCore = 0;
  soLuotLlmBatch = 0;
  const sOffDonErp = await goiSuggest(suggestBodyDon, { headers: hdrErp });
  const sOffDonPub = await goiSuggest(suggestBodyDon);
  const sOffLoErp = await goiSuggest(suggestBodyLo, { headers: hdrErp });
  await BONG.choNenXong();
  const demOff = { core: soLuotSuggestCore, llmBatch: soLuotLlmBatch, log: docLog().length };

  process.env.HS_BONG_PHEU_7_KENH = 'shadow';
  soLuotSuggestCore = 0;
  soLuotLlmBatch = 0;
  const sShDonErp = await goiSuggest(suggestBodyDon, { headers: hdrErp });
  const sShDonPub = await goiSuggest(suggestBodyDon);
  const sShLoErp = await goiSuggest(suggestBodyLo, { headers: hdrErp });
  await BONG.choNenXong();
  const demSh = { core: soLuotSuggestCore, llmBatch: soLuotLlmBatch, log: docLog().length };

  const hSugUnsetDonErp = shaBoThoiGian(sUnsetDonErp.json);
  const hSugOffDonErp = shaBoThoiGian(sOffDonErp.json);
  const hSugShDonErp = shaBoThoiGian(sShDonErp.json);
  const hSugUnsetDonPub = shaBoThoiGian(sUnsetDonPub.json);
  const hSugOffDonPub = shaBoThoiGian(sOffDonPub.json);
  const hSugShDonPub = shaBoThoiGian(sShDonPub.json);
  const hSugUnsetLoErp = shaBoThoiGian(sUnsetLoErp.json);
  const hSugOffLoErp = shaBoThoiGian(sOffLoErp.json);
  const hSugShLoErp = shaBoThoiGian(sShLoErp.json);

  check(`POST /api/suggest đơn lẻ + batch: OFF == unset == shadow SHA-256 (đơn ${hSugShDonErp.slice(0, 12)}, lô ${hSugShLoErp.slice(0, 12)}), 0 tăng LLM, 0 dòng log khi off`,
    sUnsetDonErp.code === 200 && sOffDonErp.code === 200 && sShDonErp.code === 200
      && sUnsetDonPub.code === 200 && sOffDonPub.code === 200 && sShDonPub.code === 200
      && sUnsetLoErp.code === 200 && sOffLoErp.code === 200 && sShLoErp.code === 200
      && hSugUnsetDonErp === hSugOffDonErp && hSugOffDonErp === hSugShDonErp
      && hSugUnsetDonPub === hSugOffDonPub && hSugOffDonPub === hSugShDonPub
      && hSugUnsetLoErp === hSugOffLoErp && hSugOffLoErp === hSugShLoErp
      && demUnset.core === 2 && demOff.core === 2 && demSh.core === 2
      && demUnset.llmBatch === 1 && demOff.llmBatch === 1 && demSh.llmBatch === 1
      && demUnset.log === 0 && demOff.log === 0 && demSh.log === 4,
    { demUnset, demOff, demSh, hSugOffDonErp, hSugShDonErp, hSugOffLoErp, hSugShLoErp });

  // ── 10. Đủ nhánh POST /api/suggest khi HS_BONG_PHEU_7_KENH=shadow: thường + riêng tư + cache + holdout + batch ──
  xoaLog();
  const biMatSuggest = 'KHACH_RIENG_TU_SUGGEST_777';
  const biMatHanSuggest = '微型电磁阀秘密';
  const gocSuggestStub = fakeSuggestCoreImpl;
  fakeSuggestCoreImpl = async () => ({
    code: 200,
    json: {
      status: 'REVIEW',
      suggestions: [{ hsCode: '84818099', confidence: 88, reasoning: 'Van điện từ' }],
      queryUnderstanding: {
        applied: true,
        searchTextVi: `Van điện từ ${biMatSuggest}`,
        productFactsVi: { tenHangVi: `Van điện từ ${biMatSuggest}` },
      },
      engine: 'llm',
      degraded: false,
      ms: 7,
    },
  });
  await goiSuggest({ description: `${biMatSuggest} ${biMatHanSuggest}` }, { headers: hdrErp });
  await BONG.choNenXong();
  const thoLogSuggest = fs.readFileSync(TEP_LOG, 'utf8');
  const dongSuggestThuong = docLog()[0];
  check('POST /api/suggest đơn lẻ shadow: ghi endpoint=suggest, boQua=null, cuTopHs/cuNhom4/pheuNhom4/h4TrangThai, chiPhiLlm=0 và 0 rò rỉ riêng tư',
    Boolean(dongSuggestThuong)
      && dongSuggestThuong.endpoint === 'suggest'
      && dongSuggestThuong.benGoi === 'erp'
      && dongSuggestThuong.noiBo === true
      && dongSuggestThuong.boQua === null
      && dongSuggestThuong.ok === true
      && dongSuggestThuong.cuTopHs === '84818099'
      && dongSuggestThuong.cuNhom4 === '8481'
      && Array.isArray(dongSuggestThuong.pheuNhom4) && dongSuggestThuong.pheuNhom4.includes('8481')
      && dongSuggestThuong.h4TrangThai === 'CHOT'
      && dongSuggestThuong.chiPhiLlm?.soLuot === 0
      && dongSuggestThuong.chiPhiLlm?.usd === 0
      && !thoLogSuggest.includes(biMatSuggest)
      && !thoLogSuggest.includes(biMatHanSuggest)
      && !thoLogSuggest.includes('k-erp-secret')
      && Object.keys(dongSuggestThuong).every((k) => BONG.KHOA_CHAY.includes(k)),
    { dongSuggestThuong, thoLog: thoLogSuggest.slice(0, 300) });

  // Đơn lẻ cached: true và đơn lẻ holdout
  xoaLog();
  fakeSuggestCoreImpl = async () => ({
    code: 200,
    json: {
      status: 'REVIEW',
      cached: true,
      suggestions: [{ hsCode: '84818099', confidence: 85 }],
      engine: 'llm',
      degraded: false,
    },
  });
  await goiSuggest(suggestBodyDon, { headers: hdrErp });
  fakeSuggestCoreImpl = gocSuggestStub;
  await goiSuggest(suggestBodyDon, { headers: { ...hdrErp, 'x-oz-eval-holdout': '1' } });
  await BONG.choNenXong();
  const logSuggestBoQua = docLog();
  check('POST /api/suggest đơn lẻ cache + holdout ghi đúng boQua=cache và boQua=debug-holdout kèm endpoint=suggest',
    logSuggestBoQua.length === 2
      && logSuggestBoQua[0].endpoint === 'suggest' && logSuggestBoQua[0].boQua === 'cache' && logSuggestBoQua[0].cuTopHs === '84818099' && logSuggestBoQua[0].cuNhom4 === '8481'
      && logSuggestBoQua[1].endpoint === 'suggest' && logSuggestBoQua[1].boQua === 'debug-holdout' && logSuggestBoQua[1].cuTopHs === '84818099' && logSuggestBoQua[1].cuNhom4 === '8481',
    logSuggestBoQua);

  // Batch: thường + cache + evidence rỗng + holdout (cả 3 nhánh)
  xoaLog();
  fakeSuggestBatchCache = new Map([
    ['Van bi đồng đã lưu đệm batch', { suggestions: [{ hsCode: '84818099', confidence: 90 }], evidence: [], engine: 'llm' }],
  ]);
  await goiSuggest({
    items: [
      { id: 'c1', description: 'Van bi đồng đã lưu đệm batch' },
      { id: 'n1', description: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa' },
      { id: 'e1', description: 'Mặt hàng KHONG_UNG_VIEN thử nhánh trống batch' },
    ],
  }, { headers: hdrErp });
  await goiSuggest({
    items: [
      { id: 'hc1', description: 'Van bi đồng đã lưu đệm batch' },
      { id: 'hn1', description: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa' },
      { id: 'he1', description: 'Mặt hàng KHONG_UNG_VIEN thử holdout batch' },
    ],
  }, { headers: { ...hdrErp, 'x-oz-eval-holdout': '1' } });
  await BONG.choNenXong();
  const logBatch = docLog();
  const batchThuong = logBatch.filter((r) => r.endpoint === 'suggest_batch' && r.boQua === null);
  const batchCache = logBatch.filter((r) => r.endpoint === 'suggest_batch' && r.boQua === 'cache');
  const batchHoldout = logBatch.filter((r) => r.endpoint === 'suggest_batch' && r.boQua === 'debug-holdout');
  check('POST /api/suggest batch shadow: ghi đủ endpoint=suggest_batch cho nhánh thường (có mã + NO_CANDIDATES), nhánh cache và nhánh holdout',
    logBatch.length === 6
      && logBatch.every((r) => r.endpoint === 'suggest_batch' && r.chiPhiLlm?.soLuot === 0)
      && batchThuong.length === 2
      && batchThuong.some((r) => r.cuTopHs === '84818099' && r.h4TrangThai === 'CHOT')
      && batchThuong.some((r) => r.cuStatus === 'NO_CANDIDATES' && r.cuTopHs === null)
      && batchCache.length === 1 && batchCache[0].cuTopHs === '84818099'
      && batchHoldout.length === 3,
    { tong: logBatch.length, batchThuong, batchCache, batchHoldout });

  // Gia cố W11-P1a: facts.tenHang rỗng KHÔNG đè mất description khi queryUnderstanding.applied=false (L3: chứng minh nguồn goc_vi)
  xoaLog();
  const descFactsDe = 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa';
  let rFactsDe;
  try {
    fakeSuggestCoreImpl = async () => ({
      code: 200,
      json: {
        status: 'REVIEW',
        suggestions: [{ hsCode: '84818099', confidence: 88, reasoning: 'Van điện từ' }],
        queryUnderstanding: { applied: false },
        engine: 'llm',
        degraded: false,
        ms: 5,
      },
    });
    rFactsDe = await goiSuggest({
      description: descFactsDe,
      facts: { tenHang: '', chatLieu: 'nhựa' },
    }, { headers: hdrErp });
  } finally {
    fakeSuggestCoreImpl = gocSuggestStub;
  }
  await BONG.choNenXong();
  const dongFactsDe = docLog()[0];
  check('POST /api/suggest đơn lẻ shadow (QU=false): tenHang từ description thắng facts.tenHang rỗng, lấy nguồn goc_vi đúng độ dài và không rơi thieu-ten-vi',
    rFactsDe?.code === 200
      && rFactsDe?.json?.suggestions?.[0]?.hsCode === '84818099'
      && Boolean(dongFactsDe)
      && dongFactsDe.endpoint === 'suggest'
      && dongFactsDe.boQua === null
      && dongFactsDe.ok === true
      && dongFactsDe.nguonE === 'goc_vi'
      && dongFactsDe.doDaiCauE === descFactsDe.length,
    { code: rFactsDe?.code, dongFactsDe });

  const factsDoc = {};
  Object.defineProperty(factsDoc, 'chatLieu', {
    enumerable: true,
    get() { throw new Error('BOOM_FACTS_GETTER'); },
  });
  const gocXepBong = BONG.xepBongPheuH4;
  const gocBoQuaBong = BONG.ghiBoQuaBongPheuH4;
  let soLanNemXep = 0;
  let soLanNemBoQua = 0;
  let rFailGetter;
  let rFailDonSync;
  let rFailBatchSync;
  try {
    rFailGetter = await goiSuggest({
      description: descFactsDe,
      facts: factsDoc,
    }, { headers: hdrErp });

    BONG.xepBongPheuH4 = () => { soLanNemXep += 1; throw new Error('BOOM_SYNC_XEP_BONG'); };
    BONG.ghiBoQuaBongPheuH4 = () => { soLanNemBoQua += 1; throw new Error('BOOM_SYNC_BO_QUA_BONG'); };
    rFailDonSync = await goiSuggest(suggestBodyDon, { headers: hdrErp });
    rFailBatchSync = await goiSuggest({
      items: [
        { id: 'fc1', description: 'Van bi đồng đã lưu đệm batch' },
        { id: 'fn1', description: descFactsDe },
        { id: 'fe1', description: 'Mặt hàng KHONG_UNG_VIEN thử fail-open batch' },
      ],
    }, { headers: hdrErp });
  } finally {
    BONG.xepBongPheuH4 = gocXepBong;
    BONG.ghiBoQuaBongPheuH4 = gocBoQuaBong;
  }
  const kqBatchFail = rFailBatchSync?.json?.results || [];
  check('Luật L5 fail-open đồng bộ trên POST /api/suggest (đơn + batch): đếm đủ 4 lần ném lỗi thật (3 xep + 1 boQua) và vẫn trả 200 nguyên vẹn gửi khách',
    rFailGetter?.code === 200
      && rFailGetter?.json?.suggestions?.[0]?.hsCode === '84818099'
      && rFailDonSync?.code === 200
      && rFailDonSync?.json?.suggestions?.[0]?.hsCode === '84818099'
      && rFailBatchSync?.code === 200
      && soLanNemXep === 3
      && soLanNemBoQua === 1
      && kqBatchFail.length === 3
      && kqBatchFail.every((it) => it && !it.error && Array.isArray(it.suggestions))
      && kqBatchFail.find((it) => it.id === 'fc1')?.cached === true
      && kqBatchFail.find((it) => it.id === 'fn1')?.suggestions?.[0]?.hsCode === '84818099',
    { rFailGetter: rFailGetter?.code, rFailDonSync: rFailDonSync?.code, rFailBatchSync: rFailBatchSync?.code, soLanNemXep, soLanNemBoQua, kqBatchFail });

  // ── 11. Tổng hợp tongHopBongPheu7Kenh & baoCaoBongPheu7Kenh: theoEndpoint + lọc endpoint ──────────────────
  const mauTongHop = [
    { ts: '2026-12-09T01:00:00Z', endpoint: 'classify', benGoi: 'erp', boQua: null, ok: true, ms: 10, cuNhom4: '8481', khopNhomPheu: true, tranBacB0: 8, h4TrangThai: 'CHOT', h4KiemVetDat: true },
    { ts: '2026-12-09T01:01:00Z', benGoi: 'erp', boQua: 'cache', cuNhom4: '8481' },
    { ts: '2026-12-09T01:02:00Z', endpoint: 'suggest', benGoi: 'erp', boQua: null, ok: true, ms: 12, cuNhom4: '8481', khopNhomPheu: true, tranBacB0: 8, h4TrangThai: 'CHOT', h4KiemVetDat: true },
    { ts: '2026-12-09T01:03:00Z', endpoint: 'suggest', benGoi: 'cong-khai', boQua: 'cache', cuNhom4: '8481' },
    { ts: '2026-12-09T01:04:00Z', endpoint: 'suggest_batch', benGoi: 'erp', boQua: null, ok: true, ms: 15, cuNhom4: '8481', khopNhomPheu: true, tranBacB0: 4, h4TrangThai: 'DUNG_HOI', h4KiemVetDat: true },
  ];
  const thTatCa = BONG.tongHopBongPheu7Kenh(mauTongHop);
  const thChiSuggest = BONG.tongHopBongPheu7Kenh(mauTongHop, { endpoint: 'suggest' });
  const thHaiSuggest = BONG.tongHopBongPheu7Kenh(mauTongHop, { endpoint: 'suggest,suggest_batch' });
  check('tongHopBongPheu7Kenh đếm đúng theoEndpoint (classify, suggest, suggest_batch) và lọc theo endpoint đơn / danh sách phẩy',
    thTatCa.soDong === 5
      && thTatCa.theoEndpoint?.classify === 2
      && thTatCa.theoEndpoint?.suggest === 2
      && thTatCa.theoEndpoint?.suggest_batch === 1
      && thChiSuggest.soDong === 2
      && thChiSuggest.boLoc?.endpoint === 'suggest'
      && thChiSuggest.theoEndpoint?.suggest === 2
      && !thChiSuggest.theoEndpoint?.classify
      && !thChiSuggest.theoEndpoint?.suggest_batch
      && thHaiSuggest.soDong === 3
      && thHaiSuggest.theoEndpoint?.suggest === 2
      && thHaiSuggest.theoEndpoint?.suggest_batch === 1
      && !thHaiSuggest.theoEndpoint?.classify
      && !RE_KY_TU_PHAN_TRAM.test(JSON.stringify(thTatCa)),
    { thTatCa: thTatCa.theoEndpoint, thChiSuggest: thChiSuggest.theoEndpoint, thHaiSuggest: thHaiSuggest.theoEndpoint });

  // Kiểm truyền tiếp endpoint qua baoCaoBongPheu7Kenh đọc tệp thật trên đĩa
  xoaLog();
  await goiClassify(bodyMau, { headers: hdrErp });
  await goiSuggest(suggestBodyDon, { headers: hdrErp });
  await goiSuggest({ items: [{ id: 'x1', description: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa' }] }, { headers: hdrErp });
  await BONG.choNenXong();
  const bcAll = BONG.baoCaoBongPheu7Kenh();
  const bcSuggest = BONG.baoCaoBongPheu7Kenh({ endpoint: 'suggest' });
  const apiEpSuggest = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'suggest' }, { authorization: 'Bearer test-pheu-h4-token' });
  const apiEpHaiSuggest = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'suggest,suggest_batch' }, { authorization: 'Bearer test-pheu-h4-token' });
  const apiEpBenGoiErp = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'suggest', benGoi: 'erp' }, { authorization: 'Bearer test-pheu-h4-token' });
  const apiEpBenGoiKhac = await goiDataset({ resource: 'bong_pheu_7_kenh', endpoint: 'suggest', benGoi: 'cong-khai' }, { authorization: 'Bearer test-pheu-h4-token' });
  check('baoCaoBongPheu7Kenh & GET /api/dataset đọc tệp thật trả đủ theoEndpoint và lọc đúng giao điểm endpoint + benGoi',
    bcAll.soDong === 3
      && bcAll.theoEndpoint?.classify === 1
      && bcAll.theoEndpoint?.suggest === 1
      && bcAll.theoEndpoint?.suggest_batch === 1
      && bcSuggest.soDong === 1
      && bcSuggest.boLoc?.endpoint === 'suggest'
      && bcSuggest.theoEndpoint?.suggest === 1
      && apiEpSuggest.code === 200
      && apiEpSuggest.json?.soDong === 1
      && apiEpSuggest.json?.boLoc?.endpoint === 'suggest'
      && apiEpSuggest.json?.theoEndpoint?.suggest === 1
      && !apiEpSuggest.json?.theoEndpoint?.classify
      && apiEpHaiSuggest.code === 200
      && apiEpHaiSuggest.json?.soDong === 2
      && apiEpHaiSuggest.json?.theoEndpoint?.suggest === 1
      && apiEpHaiSuggest.json?.theoEndpoint?.suggest_batch === 1
      && !apiEpHaiSuggest.json?.theoEndpoint?.classify
      && apiEpBenGoiErp.code === 200
      && apiEpBenGoiErp.json?.soDong === 1
      && apiEpBenGoiKhac.code === 200
      && apiEpBenGoiKhac.json?.soDong === 0
      && !RE_KY_TU_PHAN_TRAM.test(JSON.stringify(bcAll)),
    { bcAll: bcAll.theoEndpoint, bcSuggest: bcSuggest.theoEndpoint, apiEpSuggest: apiEpSuggest.json?.theoEndpoint, apiEpHaiSuggest: apiEpHaiSuggest.json?.theoEndpoint, giao: [apiEpBenGoiErp.json?.soDong, apiEpBenGoiKhac.json?.soDong] });

  // Kiểm CLI scripts/bao-cao-bong-pheu-7-kenh.mjs với --endpoint (JSON, text và lỗi mã 2)
  const cliScript = fileURLToPath(new URL('./bao-cao-bong-pheu-7-kenh.mjs', import.meta.url));
  const cliJson = spawnSync(process.execPath, [cliScript, '--endpoint=suggest', '--json'], { env: process.env, input: '', encoding: 'utf8' });
  const cliJsonObj = cliJson.status === 0 ? JSON.parse(String(cliJson.stdout || '{}').replace(/^\uFEFF/, '')) : null;
  const cliText = spawnSync(process.execPath, [cliScript, '--endpoint=suggest,suggest_batch'], { env: process.env, input: '', encoding: 'utf8' });
  const cliErr = spawnSync(process.execPath, [cliScript, '--endpoint=sai_ten'], { env: process.env, input: '', encoding: 'utf8' });
  const cliErrRong = spawnSync(process.execPath, [cliScript, '--endpoint='], { env: process.env, input: '', encoding: 'utf8' });
  check('CLI bao-cao-bong-pheu-7-kenh.mjs hỗ trợ --endpoint (JSON lọc đúng, text in Theo endpoint và từ chối giá trị sai bằng mã 2)',
    cliJson.status === 0
      && cliJsonObj?.soDong === 1
      && cliJsonObj?.boLoc?.endpoint === 'suggest'
      && cliJsonObj?.theoEndpoint?.suggest === 1
      && !cliJsonObj?.theoEndpoint?.classify
      && cliText.status === 0
      && String(cliText.stdout || '').includes('Theo endpoint:')
      && String(cliText.stdout || '').includes('"suggest":1')
      && String(cliText.stdout || '').includes('"suggest_batch":1')
      && !RE_KY_TU_PHAN_TRAM.test(String(cliText.stdout || ''))
      && cliErr.status === 2
      && cliErrRong.status === 2,
    { jsonStatus: cliJson.status, jsonObj: cliJsonObj?.theoEndpoint, textStatus: cliText.status, textOut: String(cliText.stdout || '').slice(0, 300), errStatus: [cliErr.status, cliErrRong.status] });

  // ── 12. W17-P1a: Làm ấm khởi động & Khử chạy trùng 2 lần (khớp SHA-256 tuyệt đối trên 6 câu hàng thật) ───
  BONG._datDeps({});
  xoaLog();
  delete process.env.HS_BONG_PHEU_7_KENH;
  const kqAmOff = await BONG.lamAmBongPheuH4();
  check('W17-P1a lamAmBongPheuH4 khi cờ off trả daLamAm=false, ms=0 và 0 ghi tệp log',
    kqAmOff?.daLamAm === false && kqAmOff?.cheDo === 'off' && kqAmOff?.ms === 0 && docLog().length === 0,
    kqAmOff);

  process.env.HS_BONG_PHEU_7_KENH = 'shadow';
  const kqAmOn = await BONG.lamAmBongPheuH4();
  const kqAmLan2 = await BONG.lamAmBongPheuH4();
  const ttAm = BONG.trangThaiLamAmBongPheuH4();
  check('W17-P1a lamAmBongPheuH4 khi cờ shadow làm ấm thành công, lũy đẳng ở lần gọi 2 và 0 ghi tệp log',
    kqAmOn?.daLamAm === true
      && kqAmLan2?.daLamAm === true
      && ttAm?.daLamAm === true
      && ttAm?.dangLamAm === false
      && ttAm?.loi === null
      && docLog().length === 0,
    { kqAmOn, kqAmLan2, ttAm, logLen: docLog().length });

  const bo6CauThat = [
    'vỏ ốp lưng điện thoại bằng nhựa TPU',
    'máy bơm nước ly tâm trục ngang công suất 1.5kW',
    'đèn bàn LED pin sạc có cổng USB bằng nhựa ABS',
    '6V微型电磁阀 dùng đóng mở đường ống nước sinh hoạt bằng nhựa',
    'móng tay giả bằng nhựa plastic',
    'dây chuyền sản xuất công nghiệp',
  ];
  const sha = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
  let soKhopSha = 0;
  let tongTrungDemPheu = 0;
  let tongTrungDemTim = 0;
  const chiTietLech = [];

  for (const cauHang of bo6CauThat) {
    const pheuGoc = await timTriThucKemCongVaPheu(cauHang, {
      kiemCongB0: true,
      kemCanhLoaiTru: true,
      kemPheu7Kenh: true,
      thongTinB0: { tenHang: cauHang },
    });
    const h4Goc = await diBacPhanLoai(
      { tenHang: cauHang },
      { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false, kemGoiBaoVe: false },
    );

    const boDem = BONG.taoBoDemLuotBong();
    const pheuMoi = await timTriThucKemCongVaPheu(cauHang, {
      kiemCongB0: true,
      kemCanhLoaiTru: true,
      kemPheu7Kenh: true,
      thongTinB0: { tenHang: cauHang },
      timTriThucFn: boDem.timTriThucTheoLuot,
      hopNhatUngVien4SoFn: boDem.hopNhatTheoLuot,
    });
    const h4Moi = await diBacPhanLoai(
      { tenHang: cauHang },
      {
        dungPheu7Kenh: true,
        dauBangBac4: true,
        kemRuiRo: false,
        kemGoiBaoVe: false,
        timTriThuc: boDem.timTriThucTheoLuot,
        hopNhatUngVien4So: boDem.hopNhatTheoLuot,
      },
    );

    const hP1 = sha(pheuGoc);
    const hP2 = sha(pheuMoi);
    const hH1 = sha(h4Goc);
    const hH2 = sha(h4Moi);
    if (hP1 === hP2 && hH1 === hH2) {
      soKhopSha += 1;
    } else {
      chiTietLech.push({ cauHang, pheuMatch: hP1 === hP2, h4Match: hH1 === hH2 });
    }
    tongTrungDemPheu += boDem.thongKe.soLanTrungDemHopNhat;
    tongTrungDemTim += boDem.thongKe.soLanTrungDemTimTriThuc;
  }

  check('W17-P1a khử chạy trùng bảo toàn SHA-256 tuyệt đối 6/6 câu đa chương và ghi nhận trúng đệm Phễu + timTriThuc',
    soKhopSha === bo6CauThat.length && tongTrungDemPheu >= 1 && tongTrungDemTim >= 6,
    { soKhopSha, tong: bo6CauThat.length, tongTrungDemPheu, tongTrungDemTim, chiTietLech });

  // Chạy thật 1 lượt xepBongPheuH4 không stub sau làm ấm: ghi đủ trường, 0 lỗi, 0 LLM, tốc độ ấm gọn
  xoaLog();
  const okXepThat = BONG.xepBongPheuH4(
    { tenHang: 'vỏ ốp lưng điện thoại bằng nhựa TPU' },
    { status: 'REVIEW', results: [{ hs: '39269099', confidence: 80 }] },
    { caller: 'erp', noiBo: true, endpoint: 'classify' },
  );
  await BONG.choNenXong();
  const dongThat = docLog();
  check('W17-P1a chạy thật xepBongPheuH4 không stub sau làm ấm: ok=true, chiPhiLlm=0, có nhóm Phễu 3926, ms < 5000',
    okXepThat === true
      && dongThat.length === 1
      && dongThat[0]?.ok === true
      && dongThat[0]?.chiPhiLlm?.soLuot === 0
      && Array.isArray(dongThat[0]?.pheuNhom4)
      && dongThat[0].pheuNhom4.includes('3926')
      && Number.isFinite(dongThat[0]?.ms)
      && dongThat[0].ms < 5000
      && !RE_KY_TU_PHAN_TRAM.test(JSON.stringify(dongThat[0])),
    dongThat[0]);

  // Hồi quy Kiểm toán Lỗi 1: giuTran8KB cắt ketLuan.canCu khi > 8 KB KHÔNG đột biến mảng trong boDem.timTriThucTheoLuot
  const fakeGocLon = {
    cheDo: 'tri_thuc',
    cum: ['vỏ ốp'],
    thucThe: [],
    cau: [],
    ketLuan: {
      ma: '39269099',
      canCu: Array.from({ length: 30 }, (_, i) => ({ id: `bieu:3926#${i}`, cau: 'x'.repeat(350) })),
    },
    huongDan: 'h'.repeat(400),
  };
  const boDemLoi1 = BONG.taoBoDemLuotBong({ timTriThucGoc: async () => fakeGocLon });
  const kqTran8Kb = await timTriThucKemCongVaPheu('vỏ ốp lưng điện thoại bằng nhựa TPU', {
    kiemCongB0: false,
    kemCanhLoaiTru: false,
    kemPheu7Kenh: true,
    timTriThucFn: boDemLoi1.timTriThucTheoLuot,
    hopNhatUngVien4SoFn: async () => ({ dungTaiBuoc0: false, ungVien4So: [{ ma4: '3926', diemUuTien: 100 }], thongKe: { tongNhom: 1 } }),
  });
  const docLaiTuDem = await boDemLoi1.timTriThucTheoLuot('  vỏ ốp lưng điện thoại bằng nhựa TPU  '.normalize('NFD'));
  check('W17-P1a hồi quy Lỗi 1 + khóa NFC/trim: giuTran8KB cắt canCu không đột biến demTim và khớp khóa NFC/trim',
    kqTran8Kb.kichThuoc <= 8192
      && kqTran8Kb.ketLuan?.canCu?.length < 30
      && docLaiTuDem.ketLuan?.canCu?.length === 30
      && fakeGocLon.ketLuan.canCu.length === 30
      && boDemLoi1.thongKe.soLanGoiTimTriThuc === 1
      && boDemLoi1.thongKe.soLanTrungDemTimTriThuc === 1,
    { catCon: kqTran8Kb.ketLuan?.canCu?.length, trongDem: docLaiTuDem.ketLuan?.canCu?.length, thongKe: boDemLoi1.thongKe });

  // Hồi quy Kiểm toán Lỗi 2: truyVan rỗng + thongTinB0.tenHang không tái dùng goc rỗng trong hopNhatUngVien4So
  const { hopNhatUngVien4So } = require('../lib/tri-thuc/hop-nhat-ung-vien.js');
  const { hieuHangBuoc0 } = require('../lib/tri-thuc/buoc-0-hieu-hang.js');
  const tenLoi2 = 'vỏ ốp lưng điện thoại bằng nhựa TPU';
  const kqB0Loi2 = hieuHangBuoc0({ moTaKhach: '', tenHang: tenLoi2 });
  const pheuTrucTiepLoi2 = await hopNhatUngVien4So({ truyVan: '', ketQuaCongB0: kqB0Loi2, gioiHanNhom: 16 });
  const cuaLoi2 = await timTriThucKemCongVaPheu('', {
    kiemCongB0: true,
    kemPheu7Kenh: true,
    thongTinB0: { tenHang: tenLoi2 },
  });
  const dsTrucTiepLoi2 = (pheuTrucTiepLoi2.ungVien4So || []).map((x) => x.ma4);
  const dsCuaLoi2 = cuaLoi2.ungVienPheu7Kenh?.dsMaNhom4 || [];
  const pheuCoSanRong = await hopNhatUngVien4So({
    truyVan: '',
    ketQuaCongB0: kqB0Loi2,
    gioiHanNhom: 16,
    ketQuaCuaASan: { thucThe: [], cau: [] },
  });
  const dsCoSanRong = (pheuCoSanRong.ungVien4So || []).map((x) => x.ma4);
  check('W17-P1a hồi quy Lỗi 2: truyVan rỗng + thongTinB0 khớp tuyệt đối hopNhatUngVien4So trực tiếp (không tái dùng goc rỗng)',
    dsTrucTiepLoi2.length > 0
      && JSON.stringify(dsCuaLoi2) === JSON.stringify(dsTrucTiepLoi2)
      && JSON.stringify(dsCoSanRong) === JSON.stringify(dsTrucTiepLoi2),
    { dsTrucTiepLoi2, dsCuaLoi2, dsCoSanRong });

  // Hồi quy gia cố .120: lamAmBongPheuH4 truyền tuyChonTraWebB0.cheDo='off' kể cả khi HS_BUOC_0_TRA_WEB=shadow
  const gocTraWebEnv = process.env.HS_BUOC_0_TRA_WEB;
  const traWebMod = require('../lib/tri-thuc/tra-web-buoc-0.js');
  const gocChayBongWeb = traWebMod.chayBongTraWebBuoc0Nen;
  let soLanGoiBongWebTrongLamAm = 0;
  traWebMod.chayBongTraWebBuoc0Nen = (...args) => {
    soLanGoiBongWebTrongLamAm += 1;
    return gocChayBongWeb(...args);
  };
  try {
    process.env.HS_BUOC_0_TRA_WEB = 'shadow';
    BONG._datLaiLamAm();
    const kqAmKemWeb = await BONG.lamAmBongPheuH4();
    check('W17-P1a gia cố .120: lamAmBongPheuH4 không gọi chayBongTraWebBuoc0Nen khi HS_BUOC_0_TRA_WEB=shadow',
      kqAmKemWeb?.daLamAm === true && soLanGoiBongWebTrongLamAm === 0,
      { kqAmKemWeb, soLanGoiBongWebTrongLamAm });
  } finally {
    traWebMod.chayBongTraWebBuoc0Nen = gocChayBongWeb;
    if (gocTraWebEnv === undefined) delete process.env.HS_BUOC_0_TRA_WEB;
    else process.env.HS_BUOC_0_TRA_WEB = gocTraWebEnv;
  }
} finally {
  classifyMod.classify = gocClassify;
  // ── Số đo bản chất hàng hoá (ADR-0023) trên dòng bóng: chỉ số đếm và đúng/sai, phân biệt chưa đo (null) với không có (0) ──
  {
    const thuBong = async (h4, ten) => {
      xoaLog();
      BONG._datDeps({ timTriThucKemCongVaPheu: async () => ({}), diBacPhanLoai: async (_v, tuyChon) => { thuBong.tuyChon = tuyChon; return h4; } });
      BONG.xepBongPheuH4({ tenHang: ten }, { status: 'REVIEW', results: [{ hs: '84818099' }] }, { caller: 'erp', noiBo: false });
      await BONG.choNenXong();
      return docLog()[0];
    };
    const coLech = await thuBong({ trangThai: 'CHOT', maChot: '84818099', doiChieuTienLe: { daDoiChieu: true, khop: false, tienLeKhac: [{}, {}], banChatBong: { daXep: true, soLech: 2, soBatSoat: 1, soCanhBao: 1 } } }, 'Van bi bằng đồng đã gia công');
    check('bóng bản chất: ghi số thông báo lệch mã, số sẽ dừng chờ soát, số chỉ cảnh báo; lượt bóng tự xin số đếm',
      coLech.bcDoiChieu === true && coLech.bcTbLech === 2 && coLech.bcTbBatSoat === 1 && coLech.bcTbCanhBao === 1 && typeof coLech.bcNetThuNam === 'boolean' && thuBong.tuyChon.doBanChatBong === true, coLech);
    const khop = await thuBong({ trangThai: 'CHOT', maChot: '84818099', doiChieuTienLe: { daDoiChieu: true, khop: true } }, 'Van bi bằng đồng loại nhỏ');
    check('bóng bản chất: đã đối chiếu và không lệch thì ghi 0', khop.bcDoiChieu === true && khop.bcTbLech === 0 && khop.bcTbBatSoat === 0, khop);
    const chua = await thuBong({ trangThai: 'HOI' }, 'Van bi bằng đồng loại lớn');
    check('bóng bản chất: chưa tới bước đối chiếu thì để null, không ghi 0', chua.bcDoiChieu === null && chua.bcTbLech === null && chua.bcTbBatSoat === null, chua);
    check('bóng bản chất: bộ đi bậc dừng sớm vẫn đối chiếu được với mã động cơ đang chạy trả khách',
      Number.isInteger(chua.bcCuTbLech) && Number.isInteger(chua.bcCuTbBatSoat) && chua.bcCuTbLech === chua.bcCuTbBatSoat + chua.bcCuTbCanhBao, chua);
    const gopCu = BONG.tongHopBongPheu7Kenh([{ ...chua, bcCuTbLech: 2, bcCuTbBatSoat: 1 }, { ...chua, bcCuTbLech: 0, bcCuTbBatSoat: 0 }, { ...chua, bcCuTbLech: null, bcCuTbBatSoat: null }]).banChat.maDangChay;
    check('bóng bản chất: báo cáo theo mã đang chạy không đếm lượt chưa đối chiếu được', gopCu.luotDaDoiChieu === 2 && gopCu.luotCoThongBaoLechMa === 1 && gopCu.luotSeDungChoSoat === 1, gopCu);
    const bc = BONG.tongHopBongPheu7Kenh([coLech, khop, chua]).banChat;
    check('bóng bản chất: báo cáo tách mẫu số, lượt chưa đối chiếu không lẫn vào lượt không lệch',
      bc.luotToiBuocDoiChieu === 2 && bc.luotCoThongBaoLechMa === 1 && bc.luotSeDungChoSoat === 1 && bc.luotDaXepMuc === 2 && bc.tongThongBaoLechMa === 2, bc);
    const { traDoiChieuTienLeCuoi } = require('../lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js');
    const congTac = process.env.HS_THE_BAN_CHAT;
    delete process.env.HS_THE_BAN_CHAT;
    const vao = { tenHang: 'van bi bang dong dung cho duong nuoc' };
    const gia = [{ ma: '84818072', soTb: '1/TB-THU', ngay: '2024-01-01', tenHang: 'van bi bang dong dung cho duong nuoc' }];
    const thuong = traDoiChieuTienLeCuoi('84818099', vao, { tienLeGia: gia });
    const kemDem = traDoiChieuTienLeCuoi('84818099', vao, { tienLeGia: gia, doBanChatBong: true });
    const { banChatBong, ...conLai } = kemDem;
    check('bóng bản chất: công tắc tắt thì đường khách không có ô mới; lượt bóng chỉ thêm đúng một ô số đếm',
      thuong.khop === false && !('banChatBong' in thuong) && JSON.stringify(conLai) === JSON.stringify(thuong) && banChatBong.soLech === 1, { thuong, banChatBong });
    if (congTac !== undefined) process.env.HS_THE_BAN_CHAT = congTac;
    BONG._datDeps({});
    xoaLog();
  }
  suggestCoreMod.suggestCore = gocSuggestCore;
  suggestCacheMod.getSuggestCache = gocGetSuggestCache;
  suggestCacheMod.setSuggestCache = gocSetSuggestCache;
  queryUnderstandMod.understandQuery = gocUnderstandQuery;
  suggestCandidatesMod.getCandidateEvidence = gocGetCandidateEvidence;
  llmTierMod.callLLMJson = gocCallLLMJson;
  BONG._datDeps({});
  inflight.reset();
  delete process.env.HS_BONG_PHEU_7_KENH;
  xoaLog();
}

console.log(`test-bong-pheu-7-kenh: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
