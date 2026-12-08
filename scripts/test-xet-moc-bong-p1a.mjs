#!/usr/bin/env node
/**
 * scripts/test-xet-moc-bong-p1a.mjs — Kiểm thử bộ đánh giá mốc chạy bóng 3 luồng P1a (H3 + H4 + Bước 0 tra web).
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { dataPath } = require('../lib/data-paths');
const {
  MOC_XET_P1A,
  NGUONG_LUOT_CHAY_TOI_THIEU,
  KET_LUAN_LUONG,
  KET_LUAN_CHUNG,
  chuanHoaEndpointH4,
  cheDoCoH4,
  cheDoCoTraWebB0,
  xetMocBongP1a,
  xetMocBongP1aCucBo,
  layVaXetMocBongTuMayChu,
} = require('../lib/tri-thuc/xet-moc-bong-p1a');

let passed = 0;
let failed = 0;

async function test(ten, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${ten}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${ten}`);
    console.error(err?.stack || err);
  }
}

function mauH3(ghiDe = {}) {
  return {
    daCoDuLieu: true,
    trangThaiCo: 'shadow',
    soDong: 75,
    soLuotChay: 70,
    soLuotLoi: 1,
    theoBenGoi: { erp: 50, 'cong-oz': 25 },
    cuaA: { vuot8Kb: 0 },
    doiChieuDongCoCu: { ketLuanTraiNhom4: 0 },
    chiPhiLlm: { soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 },
    ...ghiDe,
  };
}

function mauH4(ghiDe = {}) {
  return {
    daCoDuLieu: true,
    trangThaiCo: 'shadow',
    soDong: 72,
    soLuotChay: 68,
    soLuotLoi: 0,
    vuot8Kb: 0,
    soKetLuanBiPheuThuThach: 4,
    soChot8SoKiemVetDat: 12,
    chiPhiLlm: { soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 },
    ...ghiDe,
  };
}

function mauB0(ghiDe = {}) {
  return {
    daCoDuLieu: true,
    trangThaiCo: 'shadow',
    soDong: 25,
    theoKenh: { searxng: 25, minimax: 6, glm: 0, khong_kenh: 0 },
    failOpen: { soCaFailOpen: 1, tyLeFailOpen: 0.04, theoLyDo: { SEARXNG_QUA_GIO: 1 } },
    banChat: { tuDuNhoTraWeb: 9 },
    ms: { trungVi: 420, p95: 1350, lonNhat: 1900 },
    ...ghiDe,
  };
}

await test('Ca 1: Thu muc rong va co dang off tra CHUA_BAT_DU_3_CO', async () => {
  const kq = xetMocBongP1aCucBo({ env: {} });
  assert.equal(kq.mocXet, MOC_XET_P1A);
  assert.equal(kq.ketLuanChung, KET_LUAN_CHUNG.CHUA_BAT_DU_3_CO);
  assert.equal(kq.luong.h3.ketLuan, KET_LUAN_LUONG.CHUA_BAT_CO);
  assert.equal(kq.luong.h4.ketLuan, KET_LUAN_LUONG.CHUA_BAT_CO);
  assert.equal(kq.luong.buoc0TraWeb.ketLuan, KET_LUAN_LUONG.CHUA_BAT_CO);
  assert.equal(kq.checklist120.h3DangTangVa0ChiPhiLlm, false);
  assert.equal(kq.checklist120.h4DangTangVa0ChiPhiLlm, false);
  assert.equal(kq.checklist120.b0CoCaTraWebVaFailOpenAnToan, false);
});

await test('Ca 2: Ca 3 co da shadow nhung duoi nguong 67 luot tra DANG_THU_THAP va tinh dung conThieu', async () => {
  const kq = xetMocBongP1a({
    h3: mauH3({ soDong: 30, soLuotChay: 27 }),
    h4: mauH4({ soDong: 20, soLuotChay: 17 }),
    b0: mauB0({ soDong: 10 }),
  });
  assert.equal(kq.ketLuanChung, KET_LUAN_CHUNG.DANG_THU_THAP);
  assert.equal(kq.luong.h3.ketLuan, KET_LUAN_LUONG.DANG_THU_THAP);
  assert.equal(kq.luong.h3.conThieuLuotChay, NGUONG_LUOT_CHAY_TOI_THIEU - 27);
  assert.equal(kq.luong.h4.conThieuLuotChay, NGUONG_LUOT_CHAY_TOI_THIEU - 17);
  assert.equal(kq.luong.buoc0TraWeb.conThieuDong, 10);
});

await test('Ca 3: Ca 3 luong dat du nguong va an toan tra SAN_SANG_XET_BAT + checklist120 true', async () => {
  const kq = xetMocBongP1a({
    h3: mauH3(),
    h4: mauH4(),
    b0: mauB0(),
    ngayDanhGia: '2026-12-14',
  });
  assert.equal(kq.ngayDanhGia, '2026-12-14');
  assert.equal(kq.ketLuanChung, KET_LUAN_CHUNG.SAN_SANG_XET_BAT);
  assert.equal(kq.luong.h3.ketLuan, KET_LUAN_LUONG.SAN_SANG_XET_BAT);
  assert.equal(kq.luong.h4.ketLuan, KET_LUAN_LUONG.SAN_SANG_XET_BAT);
  assert.equal(kq.luong.buoc0TraWeb.ketLuan, KET_LUAN_LUONG.SAN_SANG_XET_BAT);
  assert.deepEqual(kq.checklist120, {
    h3DangTangVa0ChiPhiLlm: true,
    h4DangTangVa0ChiPhiLlm: true,
    b0CoCaTraWebVaFailOpenAnToan: true,
  });
});

await test('Ca 4: Vi pham tieu chi tat tren H3/H4 (vuot 8KB, phat sinh chi phi LLM, ty le loi > 0.05)', async () => {
  const kqVuot = xetMocBongP1a({ h3: mauH3({ cuaA: { vuot8Kb: 1 } }), h4: mauH4(), b0: mauB0() });
  assert.equal(kqVuot.ketLuanChung, KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT);
  assert.ok(kqVuot.luong.h3.viPham.includes('VUOT_8192_BYTE'));

  const kqLlm = xetMocBongP1a({
    h3: mauH3(),
    h4: mauH4({ chiPhiLlm: { soLuot: 1, tokenVao: 100, tokenRa: 20, usd: 0.001 } }),
    b0: mauB0(),
  });
  assert.equal(kqLlm.ketLuanChung, KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT);
  assert.ok(kqLlm.luong.h4.viPham.includes('PHAT_SINH_CHI_PHI_LLM'));

  const kqLoi = xetMocBongP1a({
    h3: mauH3({ soDong: 40, soLuotChay: 35, soLuotLoi: 5 }),
    h4: mauH4(),
    b0: mauB0(),
  });
  assert.equal(kqLoi.ketLuanChung, KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT);
  assert.ok(kqLoi.luong.h3.viPham.includes('TY_LE_LOI_VUOT_NGUONG'));
});

await test('Ca 5: Vi pham tieu chi tat tren Buoc 0 tra web (p95 vuot 2800ms hoac do mau lot net sai)', async () => {
  const kqCham = xetMocBongP1a({
    h3: mauH3(),
    h4: mauH4(),
    b0: mauB0({ ms: { trungVi: 1200, p95: 3200, lonNhat: 4100 } }),
  });
  assert.equal(kqCham.ketLuanChung, KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT);
  assert.ok(kqCham.luong.buoc0TraWeb.viPham.includes('DO_TRE_P95_VUOT_NGAN_SACH'));
  assert.equal(kqCham.checklist120.b0CoCaTraWebVaFailOpenAnToan, false);

  const kqLot = xetMocBongP1a({
    h3: mauH3(),
    h4: mauH4(),
    b0: mauB0(),
    doMau: { buoc0TraWeb: { webTraNetSaiLotQua: 1 } },
  });
  assert.equal(kqLot.ketLuanChung, KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT);
  assert.ok(kqLot.luong.buoc0TraWeb.viPham.includes('DO_MAU_LOT_NET_SAI'));
});

await test('Ca 6: Luat L6 — phan biet hoa thuong ten co cho H4 va Buoc 0 tra web', async () => {
  assert.equal(cheDoCoH4({ hs_bong_pheu_7_kenh: 'shadow' }), 'off');
  assert.equal(cheDoCoH4({ HS_BONG_PHEU_7_KENH: 'shadow' }), 'shadow');
  assert.equal(cheDoCoTraWebB0({ hs_buoc_0_tra_web: 'shadow' }), 'off');
  assert.equal(cheDoCoTraWebB0({ HS_BUOC_0_TRA_WEB: 'shadow' }), 'shadow');
  assert.equal(cheDoCoTraWebB0({ HS_BUOC_0_TRA_WEB: 'on' }), 'on');
});

await test('Ca 7: Doc dia cuc bo 3 tep JSONL (gom ca ban ghi B0 cu loiHoacQuaGio va moi failOpen) + loc ngay', async () => {
  const ghiJsonl = (tenTep, ds) => {
    const p = dataPath(tenTep);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, ds.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');
  };

  ghiJsonl('bong-tri-thuc-e-a.jsonl', [
    { ts: '2026-12-08T10:00:00.000Z', benGoi: 'erp', ok: true, ms: 12, kichThuoc: 1200, soThucThe: 1, chiPhiLlm: { soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 } },
    { ts: '2026-12-09T10:00:00.000Z', benGoi: 'cong-oz', ok: true, ms: 15, kichThuoc: 1400, soThucThe: 2, chiPhiLlm: { soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 } },
  ]);
  ghiJsonl('bong-pheu-7-kenh.jsonl', [
    { ts: '2026-12-09T10:05:00.000Z', benGoi: 'erp', ok: true, ms: 20, pheuKichThuoc: 2500, tranBacB0: 8, h4TrangThai: 'CHOT', h4KiemVetDat: true },
  ]);
  ghiJsonl('bong-buoc-0-tra-web.jsonl', [
    { thoiDiem: '2026-12-08T09:00:00.000Z', kenhDaDung: ['searxng'], loiHoacQuaGio: 'SEARXNG_QUA_GIO', ms: 610 },
    { thoiDiem: '2026-12-09T09:15:00.000Z', kenhDaDung: ['searxng', 'minimax'], failOpen: true, lyDoFailOpen: 'MINIMAX_QUA_GIO', 'tuDuNhờTraWeb': true, ms: 850 },
    { thoiDiem: '2026-12-09T09:20:00.000Z', kenhDaDung: ['searxng'], failOpen: false, lyDoFailOpen: null, tuDuNhoTraWeb: true, ms: 300 },
  ]);

  const kq = xetMocBongP1aCucBo({
    tu: '2026-12-09',
    den: '2026-12-09',
    env: {
      HS_BONG_TRI_THUC_E_A: 'shadow',
      HS_BONG_PHEU_7_KENH: 'shadow',
      HS_BUOC_0_TRA_WEB: 'shadow',
    },
  });
  assert.equal(kq.ketLuanChung, KET_LUAN_CHUNG.DANG_THU_THAP);
  assert.equal(kq.luong.h3.soLuotChay, 1);
  assert.equal(kq.luong.h4.soLuotChay, 1);
  assert.equal(kq.luong.buoc0TraWeb.soDong, 2);
  assert.equal(kq.luong.buoc0TraWeb.soCaFailOpen, 1);
  assert.equal(kq.luong.buoc0TraWeb.tyLeFailOpen, 0.5);
  assert.equal(kq.luong.buoc0TraWeb.tuDuNhoTraWeb, 2);

  const kqCa2Ngay = xetMocBongP1aCucBo({
    env: {
      HS_BONG_TRI_THUC_E_A: 'shadow',
      HS_BONG_PHEU_7_KENH: 'shadow',
      HS_BUOC_0_TRA_WEB: 'shadow',
    },
  });
  assert.equal(kqCa2Ngay.luong.buoc0TraWeb.soDong, 3);
  assert.equal(kqCa2Ngay.luong.buoc0TraWeb.soCaFailOpen, 2);
});

await test('Ca 8: Goi tu xa 3 cua /api/admin/* — 200 ca 3 va xu ly mem 404 tren bong-buoc-0-tra-web', async () => {
  const tokenBiMat = 'oz-test-secret-token-khong-duoc-lo-9988';
  const dsUrl = [];
  const fetch200 = async (url, init) => {
    dsUrl.push(url);
    assert.equal(init.headers.Authorization, `Bearer ${tokenBiMat}`);
    if (url.includes('bong-tri-thuc-e-a')) return { ok: true, status: 200, json: async () => mauH3() };
    if (url.includes('bong-pheu-7-kenh')) return { ok: true, status: 200, json: async () => mauH4() };
    if (url.includes('bong-buoc-0-tra-web')) return { ok: true, status: 200, json: async () => mauB0() };
    throw new Error('URL la');
  };

  const kqOk = await layVaXetMocBongTuMayChu({
    baseUrl: 'https://hs-kb.uythacnhapkhau.com/',
    token: tokenBiMat,
    tu: '2026-12-08',
    den: '2026-12-14',
    fetchImpl: fetch200,
  });
  assert.equal(dsUrl.length, 3);
  assert.equal(kqOk.ketLuanChung, KET_LUAN_CHUNG.SAN_SANG_XET_BAT);
  assert.equal(JSON.stringify(kqOk).includes(tokenBiMat), false);

  const fetchB0ChuaDeploy = async (url) => {
    if (url.includes('bong-tri-thuc-e-a')) return { ok: true, status: 200, json: async () => mauH3() };
    if (url.includes('bong-pheu-7-kenh')) return { ok: true, status: 200, json: async () => mauH4() };
    return { ok: false, status: 404, json: async () => ({ error: 'not found' }) };
  };
  const kq404 = await layVaXetMocBongTuMayChu({
    baseUrl: 'https://hs-kb.uythacnhapkhau.com',
    token: tokenBiMat,
    fetchImpl: fetchB0ChuaDeploy,
  });
  assert.equal(kq404.luong.buoc0TraWeb.ketLuan, KET_LUAN_LUONG.CHUA_CO_ENDPOINT);
  assert.equal(kq404.ketLuanChung, KET_LUAN_CHUNG.CHUA_BAT_DU_3_CO);
});

await test('Ca 9: Goi tu xa gap 401 nem KHONG_DU_QUYEN_QUAN_TRI va KHONG lo token', async () => {
  const tokenBiMat = 'secret-bearer-401-must-never-leak';
  let daNem = false;
  try {
    await layVaXetMocBongTuMayChu({
      baseUrl: 'https://hs-kb.uythacnhapkhau.com',
      token: tokenBiMat,
      fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: 'unauthorized' }) }),
    });
  } catch (err) {
    daNem = true;
    assert.equal(err.message, 'KHONG_DU_QUYEN_QUAN_TRI');
    assert.equal(String(err.stack || err.message).includes(tokenBiMat), false);
  }
  assert.equal(daNem, true);
});

await test('Ca 10: CLI scripts/xet-moc-bong-p1a.mjs — --json, dang chu, --kem-do-mau --gioi-han-mau=3, chan --token= va --gioi-han-mau=0', async () => {
  const rChan = spawnSync(process.execPath, ['scripts/xet-moc-bong-p1a.mjs', '--token=abc'], {
    encoding: 'utf8',
    input: '',
    env: process.env,
  });
  assert.equal(rChan.status, 2);

  const rGioiHanSai = spawnSync(process.execPath, ['scripts/xet-moc-bong-p1a.mjs', '--gioi-han-mau=0'], {
    encoding: 'utf8',
    input: '',
    env: process.env,
  });
  assert.equal(rGioiHanSai.status, 2);

  const rText = spawnSync(process.execPath, ['scripts/xet-moc-bong-p1a.mjs'], {
    encoding: 'utf8',
    input: '',
    env: process.env,
  });
  assert.equal(rText.status, 0);
  assert.equal(rText.stdout.includes('\x25'), false);
  assert.ok(rText.stdout.includes('Xét mốc chạy bóng 3 luồng P1a'));

  const rJson = spawnSync(process.execPath, ['scripts/xet-moc-bong-p1a.mjs', '--json'], {
    encoding: 'utf8',
    input: '',
    env: process.env,
  });
  assert.equal(rJson.status, 0);
  assert.equal(rJson.stdout.includes('\x25'), false);
  const parsed = JSON.parse(rJson.stdout);
  assert.equal(parsed.mocXet, MOC_XET_P1A);
  assert.ok(parsed.luong && parsed.luong.h3 && parsed.luong.h4 && parsed.luong.buoc0TraWeb);

  const rDoMau = spawnSync(process.execPath, ['scripts/xet-moc-bong-p1a.mjs', '--kem-do-mau', '--gioi-han-mau=3', '--json'], {
    encoding: 'utf8',
    input: '',
    env: process.env,
  });
  assert.equal(rDoMau.status, 0);
  assert.equal(rDoMau.stdout.includes('\x25'), false);
  const parsedMau = JSON.parse(rDoMau.stdout);
  assert.equal(parsedMau.doMau.h3.tong, 3);
  assert.equal(parsedMau.doMau.h3.soKetLuanSai, 0);
  assert.equal(parsedMau.doMau.h3.vuot8Kb, 0);
  assert.equal(parsedMau.doMau.h4.tong, 3);
  assert.equal(parsedMau.doMau.h4.vuot8Kb, 0);
});

await test('Ca 11: Cac ca bien (< 20 dong, H3 >= 67 nhung thieu erp/cong-oz, 1/true/yes/bong, HTTP 400/403, AbortError)', async () => {
  // Duoi 20 dong khong phat oan ty le loi hay p95
  const kqNho = xetMocBongP1a({
    h3: mauH3({ soDong: 19, soLuotChay: 10, soLuotLoi: 9 }),
    h4: mauH4({ soDong: 19, soLuotChay: 10, soLuotLoi: 9 }),
    b0: mauB0({ soDong: 19, ms: { trungVi: 1500, p95: 4500, lonNhat: 5000 } }),
  });
  assert.equal(kqNho.ketLuanChung, KET_LUAN_CHUNG.DANG_THU_THAP);
  assert.equal(kqNho.luong.h3.viPham.length, 0);
  assert.equal(kqNho.luong.h4.viPham.length, 0);
  assert.equal(kqNho.luong.buoc0TraWeb.viPham.length, 0);

  // H3 >= 67 luot chay nhung khong co erp hay cong-oz van giu DANG_THU_THAP
  const kqKhongErp = xetMocBongP1a({
    h3: mauH3({ soDong: 75, soLuotChay: 70, theoBenGoi: { 'cong-khai': 75 } }),
    h4: mauH4(),
    b0: mauB0(),
  });
  assert.equal(kqKhongErp.luong.h3.coLuotErpHoacCongOz, false);
  assert.equal(kqKhongErp.luong.h3.ketLuan, KET_LUAN_LUONG.DANG_THU_THAP);
  assert.equal(kqKhongErp.ketLuanChung, KET_LUAN_CHUNG.DANG_THU_THAP);

  // Dong bo parse co HS_BUOC_0_TRA_WEB voi tra-web-buoc-0.js
  for (const gt of ['on', '1', 'true', 'yes', 'TRUE']) {
    assert.equal(cheDoCoTraWebB0({ HS_BUOC_0_TRA_WEB: gt }), 'on');
  }
  for (const gt of ['shadow', 'bong', 'BONG']) {
    assert.equal(cheDoCoTraWebB0({ HS_BUOC_0_TRA_WEB: gt }), 'shadow');
  }
  assert.equal(cheDoCoTraWebB0({ hs_buoc_0_tra_web: '1' }), 'off');

  // HTTP 400 tren bong-buoc-0-tra-web -> CHUA_CO_ENDPOINT
  const token = 'secret-edge-token-403-abort';
  const kq400 = await layVaXetMocBongTuMayChu({
    baseUrl: 'https://hs-kb.uythacnhapkhau.com',
    token,
    fetchImpl: async (url) => {
      if (url.includes('bong-tri-thuc-e-a')) return { ok: true, status: 200, json: async () => mauH3() };
      if (url.includes('bong-pheu-7-kenh')) return { ok: true, status: 200, json: async () => mauH4() };
      return { ok: false, status: 400, json: async () => ({ error: 'unknown resource' }) };
    },
  });
  assert.equal(kq400.luong.buoc0TraWeb.ketLuan, KET_LUAN_LUONG.CHUA_CO_ENDPOINT);
  assert.equal(kq400.luong.buoc0TraWeb.maHttp, 400);

  // HTTP 403 -> KHONG_DU_QUYEN_QUAN_TRI (0 lo token)
  let err403 = null;
  try {
    await layVaXetMocBongTuMayChu({
      baseUrl: 'https://hs-kb.uythacnhapkhau.com',
      token,
      fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ error: 'forbidden' }) }),
    });
  } catch (e) { err403 = e; }
  assert.equal(err403?.message, 'KHONG_DU_QUYEN_QUAN_TRI');
  assert.equal(String(err403?.stack || err403?.message).includes(token), false);

  // AbortError -> QUA_GIO_GOI_MAY_CHU (0 lo token)
  let errAbort = null;
  try {
    await layVaXetMocBongTuMayChu({
      baseUrl: 'https://hs-kb.uythacnhapkhau.com',
      token,
      fetchImpl: async () => {
        const e = new Error(`aborted ${token}`);
        e.name = 'AbortError';
        throw e;
      },
    });
  } catch (e) { errAbort = e; }
  assert.equal(errAbort?.message, 'QUA_GIO_GOI_MAY_CHU');
  assert.equal(String(errAbort?.stack || errAbort?.message).includes(token), false);
});

await test('Ca 12: data/luat/bang-co.json dong bo laySoODau cua 3 co P1a toi /api/admin/* va scripts/xet-moc-bong-p1a.mjs', async () => {
  const bangCo = require('../data/luat/bang-co.json');
  const ds = Array.isArray(bangCo?.co) ? bangCo.co : [];
  const yeuCau = [
    { ten: 'HS_BONG_TRI_THUC_E_A', cua: '/api/admin/bong-tri-thuc-e-a', cli: 'scripts/bao-cao-bong-e-a.mjs' },
    { ten: 'HS_BONG_PHEU_7_KENH', cua: '/api/admin/bong-pheu-7-kenh', cli: 'scripts/bao-cao-bong-pheu-7-kenh.mjs' },
    { ten: 'HS_BUOC_0_TRA_WEB', cua: '/api/admin/bong-buoc-0-tra-web', cli: 'scripts/bao-cao-bong-buoc-0-tra-web.mjs' },
  ];
  for (const yc of yeuCau) {
    const muc = ds.find((c) => c.ten === yc.ten);
    assert.ok(muc && muc.bong, `thieu khai bao bong cho ${yc.ten}`);
    const nguon = String(muc.bong.laySoODau || '');
    assert.ok(nguon.includes(yc.cua), `${yc.ten}.bong.laySoODau phai tro toi ${yc.cua}`);
    assert.ok(nguon.includes(yc.cli), `${yc.ten}.bong.laySoODau phai tro toi ${yc.cli}`);
    assert.ok(nguon.includes('scripts/xet-moc-bong-p1a.mjs'), `${yc.ten}.bong.laySoODau phai nhac scripts/xet-moc-bong-p1a.mjs`);
  }
});

await test('Ca 13: Cua quan tri GET /api/dataset?resource=xet_moc_bong_p1a (401/400/200 no-store), routes.json va loc endpointH4', async () => {
  const routes = JSON.parse(fs.readFileSync(path.join(GOC, 'routes.json'), 'utf8'));
  const coRewrite = (routes.rewrites || []).some(
    (r) => r.source === '/api/admin/xet-moc-bong-p1a' && r.destination === '/api/dataset?resource=xet_moc_bong_p1a',
  );
  assert.equal(coRewrite, true, 'routes.json phai co rewrite /api/admin/xet-moc-bong-p1a');

  const cuToken = process.env.HS_API_TOKEN;
  const cuH3 = process.env.HS_BONG_TRI_THUC_E_A;
  const cuH4 = process.env.HS_BONG_PHEU_7_KENH;
  const cuB0 = process.env.HS_BUOC_0_TRA_WEB;
  process.env.HS_API_TOKEN = 'test-xet-moc-p1a-token';
  delete process.env.HS_BONG_TRI_THUC_E_A;
  delete process.env.HS_BONG_PHEU_7_KENH;
  delete process.env.HS_BUOC_0_TRA_WEB;

  const dsTep = ['bong-tri-thuc-e-a.jsonl', 'bong-pheu-7-kenh.jsonl', 'bong-buoc-0-tra-web.jsonl'].map((f) => dataPath(f));
  const datasetHandler = require('../api/dataset.js');
  const goiDataset = async (query = {}, headers = {}) => {
    let code = 200;
    let body = null;
    const h = {};
    const res = {
      setHeader(k, v) { h[String(k).toLowerCase()] = v; },
      status(c) { code = c; return this; },
      json(d) { body = d; return this; },
      end(d) { if (d) body = d; return this; },
    };
    await datasetHandler({ method: 'GET', url: '/api/dataset', query, headers }, res);
    return { code, h, json: body };
  };

  try {
    for (const p of dsTep) { if (fs.existsSync(p)) fs.unlinkSync(p); }

    const a401 = await goiDataset({ resource: 'xet_moc_bong_p1a' });
    assert.equal(a401.code, 401);
    const a401Sai = await goiDataset({ resource: 'xet_moc_bong_p1a' }, { authorization: 'Bearer sai-token' });
    assert.equal(a401Sai.code, 401);

    const auth = { authorization: 'Bearer test-xet-moc-p1a-token' };
    for (const qSai of [
      { resource: 'xet_moc_bong_p1a', tu: '09-12-2026' },
      { resource: 'xet_moc_bong_p1a', benGoi: 'erp;rm' },
      { resource: 'xet_moc_bong_p1a', kenhB0: 'searxng;rm' },
      { resource: 'xet_moc_bong_p1a', endpointH4: 'khong_hop_le' },
      { resource: 'xet_moc_bong_p1a', endpointH4: 'classify,' },
      { resource: 'xet_moc_bong_p1a', endpointH4: '' },
      { resource: 'xet_moc_bong_p1a', endpointH4: 'classify,'.repeat(20) + 'classify' },
      { resource: 'xet_moc_bong_p1a', endpoint: 'foo' },
    ]) {
      const r400 = await goiDataset(qSai, auth);
      assert.equal(r400.code, 400, `Phai tra 400 cho ${JSON.stringify(qSai)}`);
      assert.equal(r400.json?.error, 'DAU_VAO_SAI');
    }

    const aRong = await goiDataset({ resource: 'xet_moc_bong_p1a' }, auth);
    assert.equal(aRong.code, 200);
    assert.equal(aRong.h['cache-control'], 'no-store');
    assert.equal(aRong.json.ketLuanChung, KET_LUAN_CHUNG.CHUA_BAT_DU_3_CO);
    assert.equal(JSON.stringify(aRong.json).includes('\x25'), false);

    // Nap du lieu 3 luong (H4 tron classify + suggest + suggest_batch)
    process.env.HS_BONG_TRI_THUC_E_A = 'shadow';
    process.env.HS_BONG_PHEU_7_KENH = 'shadow';
    process.env.HS_BUOC_0_TRA_WEB = 'shadow';
    const ghi = (ten, ds) => {
      const p = dataPath(ten);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, ds.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');
    };
    ghi('bong-tri-thuc-e-a.jsonl', [
      { ts: '2026-12-09T01:00:00.000Z', benGoi: 'erp', ok: true, ms: 10, kichThuoc: 1200, soThucThe: 1, chiPhiLlm: { soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 } },
    ]);
    ghi('bong-pheu-7-kenh.jsonl', [
      { ts: '2026-12-09T01:01:00.000Z', benGoi: 'erp', endpoint: 'classify', ok: true, ms: 15, pheuKichThuoc: 2000, tranBacB0: 8, h4TrangThai: 'CHOT', h4KiemVetDat: true },
      { ts: '2026-12-09T01:02:00.000Z', benGoi: 'erp', endpoint: 'suggest', ok: true, ms: 14, pheuKichThuoc: 2100, tranBacB0: 8, h4TrangThai: 'CHOT', h4KiemVetDat: true },
      { ts: '2026-12-09T01:03:00.000Z', benGoi: 'cong-oz', endpoint: 'suggest_batch', ok: true, ms: 18, pheuKichThuoc: 2200, tranBacB0: 4, h4TrangThai: 'HOI' },
    ]);
    ghi('bong-buoc-0-tra-web.jsonl', [
      { thoiDiem: '2026-12-09T01:04:00.000Z', kenhDaDung: ['searxng'], failOpen: false, lyDoFailOpen: null, tuDuNhoTraWeb: true, ms: 250 },
    ]);

    const aDay = await goiDataset({ resource: 'xet_moc_bong_p1a', tu: '2026-12-09', den: '2026-12-09' }, auth);
    assert.equal(aDay.code, 200);
    assert.equal(aDay.h['cache-control'], 'no-store');
    assert.equal(aDay.json.luong.h4.soDong, 3);
    assert.equal(aDay.json.luong.h4.boLocEndpoint, null);
    assert.deepEqual(aDay.json.luong.h4.theoEndpoint, { classify: 1, suggest: 1, suggest_batch: 1 });

    const aLocEp = await goiDataset({ resource: 'xet_moc_bong_p1a', endpointH4: 'suggest,suggest_batch,suggest' }, auth);
    assert.equal(aLocEp.code, 200);
    assert.equal(aLocEp.json.luong.h4.boLocEndpoint, 'suggest,suggest_batch');
    assert.equal(aLocEp.json.luong.h4.soDong, 2);
    assert.equal(aLocEp.json.luong.h4.soLuotChay, 2);
    assert.deepEqual(aLocEp.json.luong.h4.theoEndpoint, { classify: 0, suggest: 1, suggest_batch: 1 });
    assert.equal(JSON.stringify(aLocEp.json).includes('\x25'), false);
  } finally {
    for (const p of dsTep) { if (fs.existsSync(p)) fs.unlinkSync(p); }
    if (cuToken === undefined) delete process.env.HS_API_TOKEN; else process.env.HS_API_TOKEN = cuToken;
    if (cuH3 === undefined) delete process.env.HS_BONG_TRI_THUC_E_A; else process.env.HS_BONG_TRI_THUC_E_A = cuH3;
    if (cuH4 === undefined) delete process.env.HS_BONG_PHEU_7_KENH; else process.env.HS_BONG_PHEU_7_KENH = cuH4;
    if (cuB0 === undefined) delete process.env.HS_BUOC_0_TRA_WEB; else process.env.HS_BUOC_0_TRA_WEB = cuB0;
  }
});

await test('Ca 14: Tu xa layVaXetMocBongTuMayChu chi gui ?endpoint= cho H4, tach 400 DAU_VAO_SAI va CLI --endpoint-h4', async () => {
  assert.deepEqual(chuanHoaEndpointH4(null), { hopLe: true, endpoint: null });
  assert.deepEqual(chuanHoaEndpointH4('Suggest, classify, suggest'), { hopLe: true, endpoint: 'suggest,classify' });
  assert.equal(chuanHoaEndpointH4('').hopLe, false);
  assert.equal(chuanHoaEndpointH4('classify,').hopLe, false);

  const urlDaGoi = [];
  const kqTuXa = await layVaXetMocBongTuMayChu({
    baseUrl: 'https://hs-kb.uythacnhapkhau.com',
    token: 'tok-test-w13',
    tu: '2026-12-09',
    endpointH4: 'suggest,suggest_batch,suggest',
    fetchImpl: async (url) => {
      urlDaGoi.push(url);
      if (url.includes('bong-tri-thuc-e-a')) return { ok: true, status: 200, json: async () => mauH3() };
      if (url.includes('bong-pheu-7-kenh')) {
        return {
          ok: true,
          status: 200,
          json: async () => mauH4({ boLoc: { endpoint: 'suggest,suggest_batch' }, theoEndpoint: { suggest: 40, suggest_batch: 32 } }),
        };
      }
      return { ok: true, status: 200, json: async () => mauB0() };
    },
  });
  const uH3 = new URL(urlDaGoi.find((u) => u.includes('bong-tri-thuc-e-a')));
  const uH4 = new URL(urlDaGoi.find((u) => u.includes('bong-pheu-7-kenh')));
  const uB0 = new URL(urlDaGoi.find((u) => u.includes('bong-buoc-0-tra-web')));
  assert.equal(uH3.searchParams.get('endpoint'), null, 'H3 khong duoc nhan query endpoint');
  assert.equal(uH4.searchParams.get('endpoint'), 'suggest,suggest_batch', 'H4 phai nhan dung query endpoint da khu trung');
  assert.equal(uB0.searchParams.get('endpoint'), null, 'B0 khong duoc nhan query endpoint');
  assert.equal(kqTuXa.luong.h4.boLocEndpoint, 'suggest,suggest_batch');
  assert.deepEqual(kqTuXa.luong.h4.theoEndpoint, { classify: 0, suggest: 40, suggest_batch: 32 });

  // 400 DAU_VAO_SAI tren bong-buoc-0-tra-web KHONG duoc nuot thanh CHUA_CO_ENDPOINT
  let loi400 = null;
  try {
    await layVaXetMocBongTuMayChu({
      baseUrl: 'https://hs-kb.uythacnhapkhau.com',
      token: 'tok-test-w13',
      fetchImpl: async (url) => {
        if (url.includes('bong-tri-thuc-e-a')) return { ok: true, status: 200, json: async () => mauH3() };
        if (url.includes('bong-pheu-7-kenh')) return { ok: true, status: 200, json: async () => mauH4() };
        return { ok: false, status: 400, json: async () => ({ error: 'DAU_VAO_SAI', chiTiet: ['kenh sai'] }) };
      },
    });
  } catch (e) { loi400 = e; }
  assert.equal(loi400?.message, 'LOI_HTTP_400');

  let loiEp = null;
  try {
    await layVaXetMocBongTuMayChu({
      baseUrl: 'https://hs-kb.uythacnhapkhau.com',
      token: 'tok-test-w13',
      endpointH4: 'bad_ep',
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({}) }),
    });
  } catch (e) { loiEp = e; }
  assert.equal(loiEp?.message, 'ENDPOINT_H4_KHONG_HOP_LE');

  // CLI --endpoint-h4
  const cliScript = path.join(GOC, 'scripts', 'xet-moc-bong-p1a.mjs');
  for (const argsSai of [['--endpoint-h4='], ['--endpoint-h4'], ['--endpoint-h4=khong_hop_le']]) {
    const r = spawnSync(process.execPath, [cliScript, ...argsSai], { encoding: 'utf8', input: '', env: process.env });
    assert.equal(r.status, 2, `CLI phai thoat 2 cho ${argsSai.join(' ')}`);
  }
  const rOk = spawnSync(process.execPath, [cliScript, '--endpoint-h4=classify,suggest'], { encoding: 'utf8', input: '', env: process.env });
  assert.equal(rOk.status, 0, rOk.stderr);
  assert.ok(rOk.stdout.includes('theoEndpoint='), 'CLI che do chu phai hien thi theoEndpoint');
  assert.equal(rOk.stdout.includes('\x25'), false);
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
