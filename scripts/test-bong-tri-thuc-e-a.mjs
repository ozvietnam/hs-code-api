#!/usr/bin/env node
/**
 * scripts/test-bong-tri-thuc-e-a.mjs — Cổng kiểm định Chặng Đ1 bước H3 (HS_BONG_TRI_THUC_E_A, #2779):
 *   1. Bất biến OFF == origin/main và shadow == origin/main bằng sha256 đầu ra POST /api/classify (cả khoá dịch vụ và công khai).
 *   2. Khóa phân biệt hoa/thường tên cờ trên Windows process.env (hs_bong_tri_thuc_e_a chữ thường bị từ chối).
 *   3. Luật L5 chạy bóng không chặn đường trả lời (< 100 ms khi timTriThuc treo), không đếm inflight, trần 2 + 50 → qua-tai,
 *      đang xả → dang-tat, lỗi đồng bộ / bất đồng bộ không lọt unhandledRejection và ghi ok=false.
 *   4. Đủ 7 lý do bỏ qua (cache, kho-dap-an, qua-gio không ghi lặp, debug-holdout, thieu-ten-vi, qua-tai, dang-tat).
 *   5. Ranh giới riêng tư tuyệt đối: 0 nội dung hàng của khách, 0 chữ Hán, 0 token khoá dịch vụ trong tệp số đo.
 *   6. Cửa quản trị GET /api/dataset?resource=bong_tri_thuc_e_a: 401 khi thiếu Bearer, 400 sai tham số, 200 Cache-Control: no-store.
 *   7. Đối chứng thật 20 ca ERP công khai + 39.26 (danhGiaLoEA qua timTriThuc thật): 0 kết luận sai, 0 gói vượt 8 KB.
 *
 * Tất định, 0 gọi LLM/mạng thật, dữ liệu ghi cách ly qua test-isolate-data.mjs.
 */
import './test-isolate-data.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { BO_MAU_ERP_H3 } from './bao-cao-bong-e-a.mjs';

const require = createRequire(import.meta.url);

process.env.HS_API_TOKEN = 'test-h3-token';
process.env.HS_SERVICE_TOKENS = 'erp:k-erp-secret,cong-oz:k-cong-secret';
delete process.env.HS_BONG_TRI_THUC_E_A;
delete process.env.HS_HO_SO;
delete process.env.HS_KHO_DAP_AN;
delete process.env.HS_CLASSIFY_CACHE;
delete process.env.HS_TRI_THUC_THEO_NGHIA;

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
    searchTextVi: 'Van điện từ 6V',
    productFactsVi: { tenHangVi: 'Van điện từ 6V', banChat: 'van điều khiển', chatLieu: 'kim loại', congDung: 'đóng mở lưu chất' },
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

const classifyHandler = require('../api/classify');
const datasetHandler = require('../api/dataset');
const BONG = require('../lib/tri-thuc/bong-e-a');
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
  if (clone.phases) {
    delete clone.phases.classifyMs;
    delete clone.phases.ganHoSoMs;
    delete clone.phases.afterEngineMs;
  }
  return crypto.createHash('sha256').update(JSON.stringify(clone)).digest('hex');
};

try {
  // ── 1. Kiểm tra đọc cờ & chống nhầm chữ thường trên Windows process.env ─────────────────────────────────
  check('cờ mặc định (chưa đặt env) là off', BONG.cheDoBongTriThucEA() === 'off');
  check('env giả chỉ có hs_bong_tri_thuc_e_a chữ thường vẫn bị từ chối (off)', BONG.cheDoBongTriThucEA({ hs_bong_tri_thuc_e_a: 'shadow' }) === 'off');
  check('env giả đặt HS_BONG_TRI_THUC_E_A=on vẫn bị từ chối (chỉ nhận shadow)', BONG.cheDoBongTriThucEA({ HS_BONG_TRI_THUC_E_A: 'on' }) === 'off');
  check('env giả đặt HS_BONG_TRI_THUC_E_A=shadow trả shadow', BONG.cheDoBongTriThucEA({ HS_BONG_TRI_THUC_E_A: 'shadow' }) === 'shadow');

  // ── 2. Bất biến sha256 đầu ra POST /api/classify: unset == off == shadow (cả ERP và công khai) ───────────
  xoaLog();
  BONG._datDeps({
    timTriThuc: async () => ({
      cheDo: 'tri_thuc',
      thucThe: [{ id: 't84:0016', ten: 'Van điện từ', thuoc: [{ nut: 'bieu:8481' }] }],
      cau: [{ id: 'bieu:8481#1', nut: 'bieu:8481' }],
      kichThuoc: 1200,
    }),
  });
  const bodyMau = { tenHang: '6V微型电磁阀', nameZh: '6V微型电磁阀', specs: '24V DC' };
  const hdrErp = { authorization: 'Bearer k-erp-secret' };

  delete process.env.HS_BONG_TRI_THUC_E_A;
  const rUnsetErp = await goiClassify(bodyMau, { headers: hdrErp });
  const rUnsetPub = await goiClassify(bodyMau);
  await BONG.choNenXong();
  check('khi cờ chưa đặt: trả 200 và không ghi dòng shadow nào', rUnsetErp.code === 200 && rUnsetPub.code === 200 && docLog().length === 0, docLog().length);

  process.env.HS_BONG_TRI_THUC_E_A = 'off';
  const rOffErp = await goiClassify(bodyMau, { headers: hdrErp });
  const rOffPub = await goiClassify(bodyMau);
  await BONG.choNenXong();
  const hUnsetErp = shaBoThoiGian(rUnsetErp.json);
  const hOffErp = shaBoThoiGian(rOffErp.json);
  const hUnsetPub = shaBoThoiGian(rUnsetPub.json);
  const hOffPub = shaBoThoiGian(rOffPub.json);
  check(`OFF == unset byte-for-byte sha256 (ERP ${hOffErp.slice(0, 12)}, công khai ${hOffPub.slice(0, 12)}) và 0 dòng log`,
    hOffErp === hUnsetErp && hOffPub === hUnsetPub && docLog().length === 0, { hUnsetErp, hOffErp, n: docLog().length });

  process.env.HS_BONG_TRI_THUC_E_A = 'shadow';
  const rShErp = await goiClassify(bodyMau, { headers: hdrErp });
  const rShPub = await goiClassify(bodyMau);
  await BONG.choNenXong();
  const hShErp = shaBoThoiGian(rShErp.json);
  const hShPub = shaBoThoiGian(rShPub.json);
  check(`shadow == OFF byte-for-byte sha256 (ERP ${hShErp.slice(0, 12)}, công khai ${hShPub.slice(0, 12)})`,
    hShErp === hUnsetErp && hShPub === hUnsetPub, { hUnsetErp, hShErp, hUnsetPub, hShPub });
  const log2 = docLog();
  check('chế độ shadow ghi đúng 2 dòng (1 erp + 1 cong-khai) đầy đủ benGoi, boQua=null, chiPhiLlm, coChuHanGoc=true, khopNhomThucThe=true',
    log2.length === 2
      && log2[0].benGoi === 'erp' && log2[1].benGoi === 'cong-khai'
      && log2.every((r) => r.boQua === null && r.ok === true && r.coChuHanGoc === true && r.nguonE === 'vong1_qu' && r.khopNhomThucThe === true && r.khopNhomCuaA === true && r.chiPhiLlm?.soLuot === 0 && r.chiPhiLlm?.usd === 0),
    log2);

  // ── 3. Luật L5: KHÔNG chặn đường trả lời + không đếm inflight + trần 2+50 (qua-tai) + dang-tat + bắt lỗi ──
  xoaLog();
  inflight.reset();
  let moCong = () => {};
  let dangChayStub = 0;
  let dinhStub = 0;
  const congTre = new Promise((r) => { moCong = r; });
  BONG._datDeps({
    timTriThuc: async () => {
      dangChayStub += 1;
      dinhStub = Math.max(dinhStub, dangChayStub);
      try {
        await congTre;
        return { cheDo: 'tri_thuc', thucThe: [], cau: [{ id: 'bieu:8481#1', nut: 'bieu:8481' }], kichThuoc: 512 };
      } finally {
        dangChayStub -= 1;
      }
    },
  });

  const t0 = Date.now();
  const rNhanh = await goiClassify(bodyMau, { headers: hdrErp });
  const msTra = Date.now() - t0;
  check('L5 không chặn: POST /api/classify trả 200 trong < 100 ms khi timTriThuc đang treo vô hạn, chưa ghi dòng, inflight=0',
    rNhanh.code === 200 && msTra < 100 && docLog().length === 0 && inflight.soDangChay() === 0 && (BONG.trangThaiNen().dangChay + BONG.trangThaiNen().cho) === 1,
    { msTra, logLen: docLog().length, inflight: inflight.soDangChay(), nen: BONG.trangThaiNen() });

  // Bơm vượt trần NEN_TOI_DA (2) + NEN_HANG_CHO (50): thêm 54 lượt nữa (tổng 55 → đúng 3 lượt qua-tai)
  const tongBom = BONG.NEN_TOI_DA + BONG.NEN_HANG_CHO + 3;
  for (let i = 1; i < tongBom; i += 1) {
    BONG.xepBongTriThucEA(bodyMau, rNhanh.json, { caller: 'cong-oz', noiBo: false });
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

  // Đang xả container (dang-tat)
  xoaLog();
  inflight.datDangXa(true);
  const kqDangTat = BONG.xepBongTriThucEA(bodyMau, rNhanh.json, { caller: 'erp', noiBo: true });
  inflight.reset();
  const logDangTat = docLog();
  check('L5 tắt êm: khi inflight.laDangXa()=true thì không nhận việc mới và ghi boQua="dang-tat"',
    kqDangTat === false && logDangTat.length === 1 && logDangTat[0].boQua === 'dang-tat' && logDangTat[0].benGoi === 'erp',
    logDangTat);

  // Lỗi ném đồng bộ và promise reject trong timTriThuc không lọt unhandledRejection
  xoaLog();
  BONG._datDeps({ timTriThuc: () => { throw new Error('LOI_DONG_BO_THU'); } });
  BONG.xepBongTriThucEA(bodyMau, rNhanh.json, { caller: 'erp' });
  await BONG.choNenXong();
  BONG._datDeps({ timTriThuc: async () => { throw new Error('LOI_ASYNC_THU'); } });
  BONG.xepBongTriThucEA(bodyMau, rNhanh.json, { caller: 'erp' });
  await BONG.choNenXong();
  const logLoi = docLog();
  check('L5 chịu lỗi: ném đồng bộ & reject không lọt unhandledRejection và đều ghi ok=false + mã lỗi',
    rejRoi.length === 0 && logLoi.length === 2 && logLoi.every((r) => r.ok === false && /^LOI_/.test(r.loi || '')),
    { rejRoi, logLoi });

  // ── 4. Đủ các lý do bỏ qua qua POST /api/classify: cache, kho-dap-an, debug-holdout, qua-gio (0 ghi lặp), thieu-ten-vi ──
  xoaLog();
  BONG._datDeps({
    timTriThuc: async () => ({ cheDo: 'tri_thuc', thucThe: [], cau: [], kichThuoc: 200 }),
  });

  // 4a. kho-dap-an
  fakeKhoHit = { status: 'REVIEW', results: [{ hs: '39269099', confidence: 90 }] };
  await goiClassify(bodyMau, { headers: hdrErp });
  fakeKhoHit = null;

  // 4b. cache
  fakeCacheHit = { status: 'REVIEW', results: [{ hs: '84818099', confidence: 85 }] };
  await goiClassify(bodyMau, { headers: hdrErp });
  fakeCacheHit = null;

  // 4c. debug-holdout (ERP debug=true và công khai X-OZ-Eval-Holdout)
  await goiClassify({ ...bodyMau, debug: true }, { headers: hdrErp });
  await goiClassify(bodyMau, { headers: { 'x-oz-eval-holdout': '1' } });

  // 4d. qua-gio (chứng minh không ghi lặp khi promise động cơ giải quyết muộn sau 503)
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

  // 4e. thieu-ten-vi (vòng 1 lỗi, chỉ còn chữ Hán thuần)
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
  const biMatTen = 'KHACH_RIENG_TU_BI_MAT_999';
  const biMatHan = '微型电磁阀秘密';
  BONG.xepBongTriThucEA(
    { tenHang: `${biMatTen} ${biMatHan}`, nameZh: biMatHan },
    { status: 'REVIEW', results: [{ hs: '84818099' }], queryUnderstanding: { applied: true, searchTextVi: `Van điện từ ${biMatTen}` } },
    { caller: 'ten-la-khong-hop-le:secret-token-xyz', noiBo: false },
  );
  await BONG.choNenXong();
  const thoLog = fs.readFileSync(TEP_LOG, 'utf8');
  const dongRiengTu = docLog()[0];
  check('riêng tư tuyệt đối: 0 tên hàng khách, 0 chữ Hán, 0 token khoá dịch vụ; caller lạ quy về "khac", chỉ khoá danh sách trắng',
    !thoLog.includes(biMatTen)
      && !thoLog.includes(biMatHan)
      && !thoLog.includes('secret-token')
      && !thoLog.includes('k-erp-secret')
      && dongRiengTu.benGoi === 'khac'
      && Object.keys(dongRiengTu).every((k) => BONG.KHOA_CHAY.includes(k)),
    { thoLog: thoLog.slice(0, 300) });

  // ── 6. Cửa quản trị GET /api/dataset?resource=bong_tri_thuc_e_a ───────────────────────────────────────────
  const a401 = await goiDataset({ resource: 'bong_tri_thuc_e_a' });
  const a400Ngay = await goiDataset({ resource: 'bong_tri_thuc_e_a', tu: '07-12-2026' }, { authorization: 'Bearer test-h3-token' });
  const a400BenGoi = await goiDataset({ resource: 'bong_tri_thuc_e_a', benGoi: 'erp;rm' }, { authorization: 'Bearer test-h3-token' });
  const a200 = await goiDataset({ resource: 'bong_tri_thuc_e_a' }, { authorization: 'Bearer test-h3-token' });
  check('cửa admin bong_tri_thuc_e_a: 401 không khoá, 400 sai ngày/benGoi, 200 kèm Cache-Control: no-store và đúng số liệu',
    a401.code === 401
      && a400Ngay.code === 400
      && a400BenGoi.code === 400
      && a200.code === 200
      && a200.h['cache-control'] === 'no-store'
      && a200.json?.daCoDuLieu === true
      && a200.json?.soLuotChay === 1
      && a200.json?.chiPhiLlm?.soLuot === 0,
    { c401: a401.code, c400: [a400Ngay.code, a400BenGoi.code], c200: a200.code, h: a200.h, json: a200.json });

  // Trạng thái chưa có tệp trên đĩa (Luật L6: daCoDuLieu === false)
  xoaLog();
  const aRong = await goiDataset({ resource: 'bong_tri_thuc_e_a' }, { authorization: 'Bearer test-h3-token' });
  check('L6 khi chưa có tệp số đo: daCoDuLieu=false, soDong=0', aRong.code === 200 && aRong.json?.daCoDuLieu === false && aRong.json?.soDong === 0, aRong.json);

  // ── 6b. Ca ngược chống hồi quy BLOCKER 1 (layNhom4) & BLOCKER 2 (danhGiaLoEA 6 số) ────────────────────────
  const nhomAo = BONG.tachNhom4TuTriThuc({
    thucThe: [],
    cau: [
      { nut: 'chuong:84:kq:16' },
      { nut: 'chuong:94:kq:25' },
      { nut: 'chuong:85:cg:12:b:iv' },
      { nut: 'phan:XVI:kq:58' },
      { nut: 'gir:1:ct:5' },
      { nut: 'tb:3609:1' },
    ],
  });
  const nhomThat = BONG.tachNhom4TuTriThuc({
    thucThe: [
      { thuoc: [{ nut: 'bieu:848180:td6' }, { nut: '8483.90.99' }] },
    ],
    cau: [
      { nut: 'nhom:8504:ct:1' },
      { nut: 'pn:401699' },
      { nut: 'sen:39229011:1' },
      { nut: 'wco:392690:13#1' },
      { nut: 'en:85389019' },
    ],
  });
  check('L3/L7 ca ngược tachNhom4TuTriThuc: không bịa nhóm 4 số từ chuong:/phan:/gir:/tb:, vẫn trích đủ bieu/nhom/pn/sen/wco/en/mã trần',
    nhomAo.nhom4ThucThe.length === 0
      && nhomAo.nhom4TatCa.length === 0
      && JSON.stringify(nhomThat.nhom4ThucThe) === JSON.stringify(['8481', '8483'])
      && JSON.stringify(nhomThat.nhom4TatCa) === JSON.stringify(['8481', '8483', '8504', '4016', '3922', '3926', '8538']),
    { nhomAo, nhomThat });

  BONG._datDeps({
    timTriThuc: async () => ({
      cheDo: 'tri_thuc',
      ketLuan: { ma: '40169390' },
      thucThe: [{ id: 'stub', chot: { ma: '40169390' }, thuoc: [{ nut: 'bieu:40169390' }] }],
      cau: [],
      kichThuoc: 300,
    }),
  });
  const kqPn6Sai = await BONG.danhGiaLoEA([{ stt: 35, tenHang: 'Dao gạt mực', maDoiChung: ['400821', '401699'] }]);
  BONG._datDeps({
    timTriThuc: async () => ({
      cheDo: 'tri_thuc',
      ketLuan: { ma: '40169959' },
      thucThe: [{ id: 'stub', chot: { ma: '40169959' }, thuoc: [{ nut: 'bieu:40169959' }] }],
      cau: [],
      kichThuoc: 300,
    }),
  });
  const kqPn6Dung = await BONG.danhGiaLoEA([{ stt: 35, tenHang: 'Dao gạt mực', maDoiChung: ['400821', '401699'] }]);
  check('L3/H3 ca ngược danhGiaLoEA bậc 6 số: 40169390 trái 401699 phải báo SAI (soKetLuanSai=1); 40169959 khớp 401699 báo DUNG_PN6 (soKetLuanSai=0)',
    kqPn6Sai.soKetLuanSai === 1 && kqPn6Sai.chiTiet[0].ketLuanTrangThai === 'SAI'
      && kqPn6Dung.soKetLuanSai === 0 && kqPn6Dung.chiTiet[0].ketLuanTrangThai === 'DUNG_PN6',
    { kqPn6Sai: kqPn6Sai.chiTiet, kqPn6Dung: kqPn6Dung.chiTiet });

  // ── 7. Đối chứng thật 20 ca ERP công khai + 39.26 qua timTriThuc thật (không stub, không LLM) ─────────────
  BONG._datDeps({});
  const doMau = await BONG.danhGiaLoEA(BO_MAU_ERP_H3);
  check(`đối chứng thật 20 ca E → A (19 ca ERP tiếng Trung + 39.26): chạy đủ 20/20, 0 kết luận sai, 0 gói vượt 8 KB, Cửa A đúng nhóm ${doMau.coNhomDungCuaA}/20 (>= 13)`,
    doMau.tong === 20
      && doMau.soChay === 20
      && doMau.soBoQua === 0
      && doMau.soKetLuanSai === 0
      && doMau.vuot8Kb === 0
      && doMau.coNhomDungCuaA >= 13
      && doMau.soKetLuanDungMa8 >= 1,
    {
      tong: doMau.tong, soChay: doMau.soChay, coNhomDungThucThe: doMau.coNhomDungThucThe,
      coNhomDungCuaA: doMau.coNhomDungCuaA, rongThucThe: doMau.rongThucThe,
      soKetLuan: doMau.soKetLuan, soKetLuanDungMa8: doMau.soKetLuanDungMa8,
      soKetLuanSai: doMau.soKetLuanSai, vuot8Kb: doMau.vuot8Kb,
    });
} finally {
  classifyMod.classify = gocClassify;
  BONG._datDeps({});
  inflight.reset();
  delete process.env.HS_BONG_TRI_THUC_E_A;
  xoaLog();
}

console.log(`test-bong-tri-thuc-e-a: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
