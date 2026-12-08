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

const require = createRequire(import.meta.url);
const { dataPath } = require('../lib/data-paths');
const {
  MOC_XET_P1A,
  NGUONG_LUOT_CHAY_TOI_THIEU,
  KET_LUAN_LUONG,
  KET_LUAN_CHUNG,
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

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
