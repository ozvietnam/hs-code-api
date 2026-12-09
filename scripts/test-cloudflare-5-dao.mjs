#!/usr/bin/env node
/**
 * scripts/test-cloudflare-5-dao.mjs
 * Bo kiem thu cho khung 5 dao Cloudflare (lib/cloudflare/nam-dao-cf.js, cloudflare/5-dao/cua-worker.mjs,
 * va CLI scripts/cloudflare/dong-goi-5-dao.mjs). Khong LLM, khong mang, khong ghi vao repo.
 */

import './test-isolate-data.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const {
  KHUON_CF_5_DAO,
  TRAN_GOI_BYTE,
  SO_DO_5_DAO_CF,
  BANG_DINH_TUYEN_16_API_CF,
  chonBanSaoTheoBam,
  dongGoi5DaoCloudflare,
  xuatSqlD1Cho5Dao,
  dieuPhoiCua5Dao,
  taoBoThucThi5DaoCucBo,
  kiemDoiChung5DaoVoiNha,
  doiChungSongSongBoChuan5Dao,
} = require('../lib/cloudflare/nam-dao-cf.js');
const { chu: docCauLuatNha } = require('../lib/tri-thuc/ghim-toa-do');

const cuaWorker = (await import(pathToFileURL(path.join(GOC, 'cloudflare/5-dao/cua-worker.mjs')).href)).default;
const daoWorker = (await import(pathToFileURL(path.join(GOC, 'cloudflare/5-dao/dao-worker.mjs')).href)).default;

function taoD1GiaLap(sqliteDb) {
  return {
    prepare(sql) {
      const stmt = sqliteDb.prepare(sql);
      let args = [];
      return {
        bind(...thamSo) {
          args = thamSo;
          return this;
        },
        async all() {
          const results = stmt.all(...args);
          return { results, success: true };
        },
        async first() {
          const row = stmt.get(...args);
          return row === undefined ? null : row;
        },
        async run() {
          const info = stmt.run(...args);
          return { success: true, meta: info };
        },
      };
    },
  };
}

function napSqlDaoVaoSqlite({ sqliteDb, schemaSql, thuMucDao }) {
  sqliteDb.exec(schemaSql);
  const dotDirs = fs.readdirSync(thuMucDao)
    .filter((d) => /^dot-\d+$/.test(d))
    .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));
  for (const dot of dotDirs) {
    const dotPath = path.join(thuMucDao, dot);
    const files = fs.readdirSync(dotPath).filter((f) => f.endsWith('.sql')).sort();
    for (const f of files) {
      sqliteDb.exec(fs.readFileSync(path.join(dotPath, f), 'utf8'));
    }
  }
}

let xanh = 0;
let do_ = 0;

function ca(ten, dieuKien, chiTiet) {
  if (dieuKien) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

// 1. Kien truc 5 dao x 2 tai khoan tach roi (A giao B = rong)
const dsDao = Object.values(SO_DO_5_DAO_CF);
const tatCaTk = dsDao.flatMap((d) => d.taiKhoan);
ca('so do 5 dao co dung 5 dao va 10 tai khoan khong trung', dsDao.length === 5 && tatCaTk.length === 10 && new Set(tatCaTk).size === 10);

// 2. Bang dinh tuyen phu 100 tren 100 so tep trong api/
const tepApiThucTe = fs.readdirSync(path.join(GOC, 'api')).filter((f) => f.endsWith('.js')).map((f) => `api/${f}`).sort();
const tepTrongBang = BANG_DINH_TUYEN_16_API_CF.map((r) => r.tep).sort();
ca('bang dinh tuyen CF phu du moi tep api/*.js khong sot khong du', JSON.stringify(tepApiThucTe) === JSON.stringify(tepTrongBang),
  `${tepApiThucTe.length} vs ${tepTrongBang.length}`);

// 3. chonBanSaoTheoBam phan bo on dinh trong cap 2 tai khoan
const tkA = chonBanSaoTheoBam(['tk3', 'tk4'], 'ten-thu-1');
const tkB = chonBanSaoTheoBam(['tk3', 'tk4'], 'ten-thu-1');
ca('chonBanSaoTheoBam tat dinh cung ten cung tai khoan', tkA === tkB && ['tk3', 'tk4'].includes(tkA));

// 4. Dong goi 5 dao tren tap chuong 39,73,84,85 ra thu muc tam: tat dinh bundleSha, khong trung lap bieu:
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf5dao-'));
try {
  const out1 = dongGoi5DaoCloudflare({ thuMucGoc: GOC, thuMucRa: path.join(tmpDir, 'lan1'), dsChuong: ['39', '73', '84', '85'], ngayThamChieu: '2026-12-09' });
  const out2 = dongGoi5DaoCloudflare({ thuMucGoc: GOC, thuMucRa: path.join(tmpDir, 'lan2'), dsChuong: ['39', '73', '84', '85'], ngayThamChieu: '2026-12-09' });
  ca('dongGoi5DaoCloudflare ra bundleSha tat dinh 64 ky tu hex va khop 2 lan chay', /^[0-9a-f]{64}$/.test(out1.manifest.bundleSha) && out1.manifest.bundleSha === out2.manifest.bundleSha);
  ca('manifest ghi dung khuon cf-5-dao@v1 va du 5 tap du lieu dao', out1.manifest.khuon === KHUON_CF_5_DAO && fs.existsSync(path.join(tmpDir, 'lan1', 'manifest-5-dao.json')) && fs.existsSync(path.join(tmpDir, 'lan1', 'dao-4-goi-bac.jsonl')));

  const dongDao3 = fs.readFileSync(path.join(tmpDir, 'lan1', 'dao-3-do-thi.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const cauDao3 = dongDao3.filter((x) => x.loai === 'cau');
  ca('dao_3_do_thi da khu lap: 100 tren 100 dong cau co dau # khong lap nut goc', cauDao3.length > 100 && cauDao3.every((c) => String(c.id).includes('#')));

  const dongDao4 = fs.readFileSync(path.join(tmpDir, 'lan1', 'dao-4-goi-bac.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  ca('dao_4_goi_bac chia manh khong vuot tran 6500 byte', dongDao4.length > 0 && dongDao4.every((g) => Buffer.byteLength(g.noiDung, 'utf8') <= TRAN_GOI_BYTE));

  // 5. Cong doi chung voi kho goc o nha
  const doiChung = await kiemDoiChung5DaoVoiNha({ thuMucGoc: GOC, dsChuong: ['39', '73', '84', '85'] });
  ca('kiemDoiChung5DaoVoiNha dat toan bo cong (chu luat, TPU 3926, dong co 8501, may bom 8413, thue)', doiChung.dat === true && doiChung.soLechChu === 0 && doiChung.soKiemChu > 10, JSON.stringify(doiChung.ketQuaCa));

  // 6. Thu vach da VAT 31/12/2026 vs 01/01/2027 trong cong doi chung + dongGoi5DaoCloudflare theo ngayThamChieu & policyCount
  const vatMau = doiChung.kqThue.find((x) => x.ma === '85011049');
  ca('doi chung thue bat duoc su doi giam VAT qua vach da 31/12/2026 -> 01/01/2027', Boolean(vatMau && vatMau.khop && vatMau.vatTruoc2027 !== vatMau.vatTu2027), JSON.stringify(vatMau));
  const out2027 = dongGoi5DaoCloudflare({ thuMucGoc: GOC, dsChuong: ['85'], ngayThamChieu: '2027-01-05' });
  const row85011049 = out2027.boNho.dao5Map.get('85011049');
  const row85011021 = out2027.boNho.dao5Map.get('85011021');
  ca('ngayThamChieu 2027-01-05 chuyen vatRate=10 va policyCount > 0 cho 85011021', Boolean(row85011049?.vatRate === '10' && row85011049?.vatReduced === false && row85011021?.policyCount > 0), JSON.stringify({ row85011049, row85011021 }));
  ca('dao 2 nap duoc tu dong nghia WCO trong synonyms.json (nhieu nguon > 3500 ban ghi o 4 chuong)', out1.boNho.dao2.soBanGhi > 3500, String(out1.boNho.dao2.soBanGhi));

  // 7. Bo dieu phoi 5 dao chuyen sang ban sao du phong khi ban chinh gap loi / 429 + dem ket qua
  const boGoiCucBo = taoBoThucThi5DaoCucBo({ boNho: out1.boNho, thuMucGoc: GOC });
  const daLoi = new Set();
  const boDem = new Map();
  const kqFailover = await dieuPhoiCua5Dao({
    ten: 'máy bơm nước ly tâm',
    maHs: '84137090',
    k: 3,
    bundleSha: out1.manifest.bundleSha,
    boDem,
    goiDao: async (daoId, tk, payload) => {
      if (daoId === 'dao_2_chi_muc' && !daLoi.has(daoId)) {
        daLoi.add(daoId);
        throw new Error('HTTP_429_MO_PHONG');
      }
      return boGoiCucBo(daoId, tk, payload);
    },
  });
  const v2 = kqFailover.vet.find((v) => v.dao === 'dao_2_chi_muc');
  ca('dieuPhoiCua5Dao tu dong chuyenBan sang tai khoan du phong khi ban chinh dao 2 loi 429', Boolean(kqFailover.ok && v2 && v2.ok && v2.chuyenBan === 1 && kqFailover.ungVien4So.some((x) => x.ma4 === '8413')));

  const kqTuDem = await dieuPhoiCua5Dao({
    ten: 'máy bơm nước ly tâm',
    maHs: '84137090',
    k: 3,
    bundleSha: out1.manifest.bundleSha,
    boDem,
    goiDao: async () => { throw new Error('KHONG_DUOC_GOI_KHI_TRUNG_DEM'); },
  });
  ca('dieuPhoiCua5Dao trung dem bo qua viec goi lai 5 dao', kqTuDem.tuDem === true && kqTuDem.ungVien4So.some((x) => x.ma4 === '8413'));

  // 8. Kiem thu Worker Cua Tong cua-worker.mjs: auth, private cache, TAM_DUNG_PHEU, /tra, doi BAN_DU_LIEU
  const demWorker = new Map();
  const envBase = {
    BAN_DU_LIEU: out1.manifest.bundleSha,
    TAM_DUNG_PHEU: '1',
    CUA_BEARER_TOKEN: 'khoa-thu-nghiem-noi-bo',
    __BO_DEM: {
      get: async (k) => demWorker.get(k) || null,
      set: async (k, v) => { demWorker.set(k, v); },
    },
    __GOI_BAN_SAO: async (daoId, tk, _pathDuong, payload) => boGoiCucBo(daoId, tk, payload),
  };

  const resSk = await cuaWorker.fetch(new Request('https://cua.example/suc-khoe'), envBase);
  const bodySk = await resSk.json();
  ca('cua-worker GET /suc-khoe tra 200 du 5 dao va cache private, no-store', resSk.status === 200 && resSk.headers.get('cache-control') === 'private, no-store' && bodySk.tamDungPheu === true);

  const resNoAuth = await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ten: 'may bom nuoc' }),
  }), envBase);
  ca('cua-worker chan 401 + no-store khi thieu Bearer token', resNoAuth.status === 401 && resNoAuth.headers.get('cache-control') === 'private, no-store');

  const res410 = await cuaWorker.fetch(new Request('https://cua.example/pheu', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer khoa-thu-nghiem-noi-bo' },
    body: JSON.stringify({ ten: 'may bom nuoc' }),
  }), envBase);
  ca('cua-worker tra 410 cho /pheu khi TAM_DUNG_PHEU=1', res410.status === 410 && res410.headers.get('cache-control') === 'private, no-store');

  const resTra1 = await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer khoa-thu-nghiem-noi-bo' },
    body: JSON.stringify({ ten: 'ốp lưng điện thoại bằng nhựa TPU', maHs: '39269099', k: 3 }),
  }), envBase);
  const jsonTra1 = await resTra1.json();
  ca('cua-worker POST /tra chay du 5 dao cho TPU ra nhom 3926 + thue + goiLuat', resTra1.status === 200 && jsonTra1.tuDem === false && jsonTra1.ungVien4So.some((x) => x.ma4 === '3926') && jsonTra1.goiLuat.length > 0 && jsonTra1.thue?.hsCode === '39269099');

  const resTra2 = await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer khoa-thu-nghiem-noi-bo' },
    body: JSON.stringify({ ten: 'ốp lưng điện thoại bằng nhựa TPU', maHs: '39269099', k: 3 }),
  }), envBase);
  const jsonTra2 = await resTra2.json();
  ca('cua-worker POST /tra lan 2 trung dem', resTra2.status === 200 && jsonTra2.tuDem === true);

  const resTraDoiBan = await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer khoa-thu-nghiem-noi-bo' },
    body: JSON.stringify({ ten: 'ốp lưng điện thoại bằng nhựa TPU', maHs: '39269099', k: 3 }),
  }), { ...envBase, BAN_DU_LIEU: 'ban-moi-002' });
  const jsonTraDoiBan = await resTraDoiBan.json();
  ca('doi BAN_DU_LIEU tu dong vo hieu dem cu tren cua-worker', resTraDoiBan.status === 200 && jsonTraDoiBan.tuDem === false);

  const demLoi = new Map();
  const resTraLoi = await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer khoa-thu-nghiem-noi-bo' },
    body: JSON.stringify({ ten: 'van dien tu khi nen', maHs: '84812090' }),
  }), {
    BAN_DU_LIEU: 'ban-loi-test',
    CUA_BEARER_TOKEN: 'khoa-thu-nghiem-noi-bo',
    __BO_DEM: { get: async (k) => demLoi.get(k) || null, set: async (k, v) => { demLoi.set(k, v); } },
  });
  ca('cua-worker /tra tra 502 va khong dau doc dem khi cac dao loi', resTraLoi.status === 502 && demLoi.size === 0);

  // 9. Kiem hop dong CLI scripts/cloudflare/dong-goi-5-dao.mjs
  const cliOut = execFileSync(process.execPath, [
    path.join(GOC, 'scripts/cloudflare/dong-goi-5-dao.mjs'),
    '--ra', path.join(tmpDir, 'cli-out'),
    '--chuong', '39,84,85',
    '--kiem-doi-chung',
    '--json',
  ], { cwd: GOC, encoding: 'utf8' });
  const cliJson = JSON.parse(cliOut);
  ca('CLI dong-goi-5-dao.mjs chay --ra --kiem-doi-chung --json EXIT=0', cliJson.ok === true && cliJson.doiChung?.dat === true);

  const cliErrFlag = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/dong-goi-5-dao.mjs'), '--co-la'], { cwd: GOC, encoding: 'utf8' });
  ca('CLI tu choi co la voi EXIT=2', cliErrFlag.status === 2);

  const cliErrRepo = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/dong-goi-5-dao.mjs'), '--ra', './xuat-tam'], { cwd: GOC, encoding: 'utf8' });
  ca('CLI chan ghi vao thu muc con trong repo voi EXIT=2', cliErrRepo.status === 2 && !fs.existsSync(path.join(GOC, 'xuat-tam')));

  const cliErrData = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/dong-goi-5-dao.mjs'), '--ra', path.join(GOC, 'data/thu')], { cwd: GOC, encoding: 'utf8' });
  ca('CLI chan ghi vao data/ voi EXIT=2', cliErrData.status === 2);

  // 10. Chặng CF-2: xuatSqlD1Cho5Dao chia lo <= 16000 byte & <= 500 dong/dot + nap vao 5 D1 node:sqlite + test dau-cuoi dao-worker <-> cua-worker
  const dsTuDienChuanMau = [
    {
      id: 'tdc-mau-3926',
      tenHangGoc: 'vòng đệm silicon chịu nhiệt màu đỏ',
      tenBanChatVi: 'vòng đệm làm kín bằng cao su silicone không gia cố',
      cumDinhDanh: ['vòng đệm silicone chịu nhiệt'],
      laBoPhan: true,
      cumLoaiTru: ['bằng kim loại', 'bằng đồng'],
      maHsChot: '40169390',
    },
    {
      id: 'tdc-mau-8501-cong-suat',
      tenHangGoc: 'động cơ điện một chiều 24V mini',
      tenBanChatVi: 'động cơ điện một chiều công suất không quá 37.5W',
      cumDinhDanh: ['động cơ điện một chiều 24V'],
      laBoPhan: true,
      dieuKienBatBuoc: [{ khoa: 'powerW', toanTu: 'lte', giaTri: 37.5 }],
      maHsChot: '85011049',
    },
    {
      id: 'tdc-mau-vo-nhua',
      tenHangGoc: 'vỏ nhựa bảo vệ đồng hồ điện',
      tenBanChatVi: 'vỏ nhựa bảo vệ đồng hồ điện chuyên dụng',
      cumDinhDanh: ['vỏ nhựa bảo vệ đồng hồ'],
      laBoPhan: false,
      maHsChot: '39269099',
    },
  ];
  const goiDayDuCf2 = path.join(tmpDir, 'goi-cf2');
  const outCf2 = dongGoi5DaoCloudflare({
    thuMucGoc: GOC,
    thuMucRa: goiDayDuCf2,
    dsChuong: ['39', '48', '64', '73', '82', '84', '85', '95'],
    ngayThamChieu: '2026-12-09',
    dsTuDienChuan: dsTuDienChuanMau,
  });
  ca('dongGoi5DaoCloudflare CF-2 xuat du dao-4-goi-nhom.jsonl va dao_4_goi_nhom trong manifest', fs.existsSync(path.join(goiDayDuCf2, 'dao-4-goi-nhom.jsonl')) && outCf2.manifest.soDong.dao_4_goi_nhom > 10);

  const sqlDirCf2 = path.join(tmpDir, 'sql-cf2');
  const keHoachCf2 = xuatSqlD1Cho5Dao({
    thuMucGoi: goiDayDuCf2,
    thuMucSqlRa: sqlDirCf2,
    tranByteMoiTep: 16000,
    tranDongMoiDot: 500,
  });
  const tatCaTepSql = Object.entries(keHoachCf2.dao).flatMap(([daoId, info]) => info.dsTep.map((rel) => path.join(sqlDirCf2, daoId, rel)));
  const maxByteThuc = Math.max(...tatCaTepSql.map((f) => fs.statSync(f).size));
  const soDotDao2 = keHoachCf2.dao.dao_2_chi_muc.soDot;
  ca('xuatSqlD1Cho5Dao tach nhieu dot (<= 500 dong/dot) va moi tep SQL <= 16000 byte UTF-8', soDotDao2 > 2 && maxByteThuc > 0 && maxByteThuc <= 16000, `soDotDao2=${soDotDao2}, maxByte=${maxByteThuc}`);

  const schemaSql = fs.readFileSync(path.join(sqlDirCf2, 'schema-d1.sql'), 'utf8');
  const dbTheoDao = {};
  for (const daoId of Object.keys(SO_DO_5_DAO_CF)) {
    const sqlite = new DatabaseSync(':memory:');
    napSqlDaoVaoSqlite({ sqliteDb: sqlite, schemaSql, thuMucDao: path.join(sqlDirCf2, daoId) });
    dbTheoDao[daoId] = taoD1GiaLap(sqlite);
  }

  const tokenDaoTest = 'dao-bi-mat-test-cf2';
  const envCuaD1 = {
    BAN_DU_LIEU: outCf2.manifest.bundleSha,
    TAM_DUNG_PHEU: '0',
    CUA_BEARER_TOKEN: 'cua-bi-mat-test-cf2',
    DAO_BEARER_TOKEN: tokenDaoTest,
  };
  for (const [daoId, def] of Object.entries(SO_DO_5_DAO_CF)) {
    for (const tk of def.taiKhoan) {
      envCuaD1[tk] = {
        fetch: (req) => daoWorker.fetch(req, {
          DB: dbTheoDao[daoId],
          DAO_ID: daoId,
          TAI_KHOAN: tk,
          BAN_DU_LIEU: outCf2.manifest.bundleSha,
          DAO_BEARER_TOKEN: tokenDaoTest,
        }),
      };
    }
  }

  // Kiem xac thuc DAO_BEARER_TOKEN tren dao-worker
  const resDaoNoAuth = await daoWorker.fetch(new Request('https://dao.internal/buoc0', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ten: 'may bom nuoc' }),
  }), { DB: dbTheoDao.dao_1_buoc0, DAO_BEARER_TOKEN: tokenDaoTest });
  ca('dao-worker chan 401 + no-store khi thieu DAO_BEARER_TOKEN', resDaoNoAuth.status === 401 && resDaoNoAuth.headers.get('cache-control') === 'private, no-store');

  const resDaoSk = await daoWorker.fetch(new Request('https://dao.internal/suc-khoe'), {
    DB: dbTheoDao.dao_2_chi_muc,
    DAO_ID: 'dao_2_chi_muc',
    TAI_KHOAN: 'tk3',
    DAO_BEARER_TOKEN: tokenDaoTest,
  });
  const bodyDaoSk = await resDaoSk.json();
  ca('dao-worker GET /suc-khoe doc dung bundleSha tu bang meta_pack cua D1', resDaoSk.status === 200 && bodyDaoSk.ok === true && bodyDaoSk.bundleSha === outCf2.manifest.bundleSha);

  // Kiem D1 param chunking (> 85 tu khoa, vuot nguong 80 bind/query cua D1)
  const truyVanDai = Array.from({ length: 95 }, (_, idx) => `tukhoa${idx}`).join(' ') + ' bơm nước ly tâm';
  const resChiMucDai = await daoWorker.fetch(new Request('https://dao.internal/chi-muc', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenDaoTest}` },
    body: JSON.stringify({ dsTruyVan: [truyVanDai] }),
  }), { DB: dbTheoDao.dao_2_chi_muc, DAO_BEARER_TOKEN: tokenDaoTest });
  const bodyChiMucDai = await resChiMucDai.json();
  ca('dao-worker /chi-muc chia lo <= 80 bind params van chay xanh voi > 90 tu khoa', resChiMucDai.status === 200 && bodyChiMucDai.ungVien.some((x) => x.ma4 === '8413'));

  // End-to-end cua-worker -> 5 dao-worker -> 5 SQLite D1
  const goiTraD1 = async (ten, maHs = null) => {
    const res = await cuaWorker.fetch(new Request('https://cua.example/tra', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer cua-bi-mat-test-cf2' },
      body: JSON.stringify({ ten, maHs, k: 3 }),
    }), envCuaD1);
    return { status: res.status, body: await res.json() };
  };

  const tpuD1 = await goiTraD1('ốp lưng điện thoại bằng nhựa TPU', '39269099');
  const noiDung3926 = (tpuD1.body.goiLuat || []).find((g) => g.khoa === 'bieu:3926')?.noiDung || null;
  ca('D1 dau-cuoi /tra TPU -> 3926 + goiLuat khop 100/100 ghim-toa-do.chu + thue 39269099',
    tpuD1.status === 200
    && tpuD1.body.ungVien4So.some((x) => x.ma4 === '3926')
    && noiDung3926 === docCauLuatNha('bieu:3926', path.join(GOC, 'data', 'luat-goc'))
    && tpuD1.body.thue?.hsCode === '39269099');

  const bomD1 = await goiTraD1('máy bơm nước ly tâm');
  const dongCoD1 = await goiTraD1('động cơ điện một chiều 24V 35W', '85011049');
  const voiZhD1 = await goiTraD1('厨房冷水水龙头 304不锈钢');
  const bienTanD1 = await goiTraD1('biến tần VFD điều khiển động cơ');
  const resBuoc0Khuon = await daoWorker.fetch(new Request('https://dao.internal/buoc0', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenDaoTest}` },
    body: JSON.stringify({ ten: 'thép làm khuôn P20' }),
  }), { DB: dbTheoDao.dao_1_buoc0, DAO_BEARER_TOKEN: tokenDaoTest });
  const bodyBuoc0Khuon = await resBuoc0Khuon.json();
  const pcbD1 = await goiTraD1('bo mạch in PCB trống chưa gắn linh kiện');
  const cuaTatD1 = await goiTraD1('vòng đệm silicon chịu nhiệt màu đỏ 30mm');

  ca('D1 dau-cuoi /tra may bom -> 8413 va dong co -> 8501',
    bomD1.status === 200 && bomD1.body.ungVien4So.some((x) => x.ma4 === '8413')
    && dongCoD1.status === 200 && dongCoD1.body.ungVien4So.some((x) => x.ma4 === '8501'));
  ca('D1 dau-cuoi /tra tieng Trung qua S1 zh -> 8481, thuong mai -> 8504/7225, de nham -> 8534',
    voiZhD1.status === 200 && voiZhD1.body.ungVien4So.some((x) => x.ma4 === '8481')
    && bienTanD1.status === 200 && bienTanD1.body.ungVien4So.some((x) => x.ma4 === '8504' && x.kenh.includes('K_THUONG_MAI'))
    && resBuoc0Khuon.status === 200 && bodyBuoc0Khuon.ungVien.some((x) => x.ma4 === '7225' && x.kenh === 'K_THUONG_MAI')
    && pcbD1.status === 200 && pcbD1.body.ungVien4So.some((x) => x.ma4 === '8534' && x.kenh.includes('K_DE_NHAM')));
  ca('D1 dau-cuoi /tra trung Cua tat Tu dien chuan -> 40169390',
    cuaTatD1.status === 200 && cuaTatD1.body.trangThai === 'TRUNG_CUA_TAT' && cuaTatD1.body.maHs === '40169390');

  // 10b. Hoi quy kiem toan CF-2 V2: dau tieng Viet, numericTermContext, dieuKienBatBuoc, chot loc B0, kieu /goi
  const goiBuoc0D1 = async (ten, extra = {}) => {
    const res = await daoWorker.fetch(new Request('https://dao.internal/buoc0', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenDaoTest}` },
      body: JSON.stringify({ ten, ...extra }),
    }), { DB: dbTheoDao.dao_1_buoc0, DAO_BEARER_TOKEN: tokenDaoTest });
    return res.json();
  };

  const b0VanSam = await goiBuoc0D1('gỗ vân sam xẻ');
  const b0Nuoc = await goiBuoc0D1('chất cô đặc pha với nước');
  const b0ButBi = await goiBuoc0D1('mua 2311 cái bút bi');
  const b0Khuon2311 = await goiBuoc0D1('thép làm khuôn 2311');
  ca('D1 /buoc0 giu dau tieng Viet va numericTermContext: khong bat nham go van sam / pha voi nuoc / 2311 but bi',
    !b0VanSam.ungVien.some((x) => x.ma4 === '8481')
    && !b0Nuoc.ungVien.some((x) => x.ma4 === '8481')
    && !b0ButBi.ungVien.some((x) => x.ma4 === '7225')
    && b0Khuon2311.ungVien.some((x) => x.ma4 === '7225' && x.kenh === 'K_THUONG_MAI'),
    JSON.stringify({ b0VanSam: b0VanSam.ungVien, b0Nuoc: b0Nuoc.ungVien, b0ButBi: b0ButBi.ungVien, b0Khuon2311: b0Khuon2311.ungVien }));

  const ct500W = await goiTraD1('động cơ điện một chiều 24V 500W');
  const ct20W = await goiTraD1('động cơ điện một chiều 24V 20W');
  const ctVoNhua = await goiTraD1('vỏ nhựa bảo vệ đồng hồ điện');
  const ctVoNhuaBiChan = await goiTraD1('vỏ nhựa bảo vệ đồng hồ điện kèm phụ tùng thay thế');
  ca('D1 cua_tat kiem du dieuKienBatBuoc (500W chan, 20W trung) va khong tu chan cum trong khoaChuan',
    ct500W.body.trangThai !== 'TRUNG_CUA_TAT'
    && ct20W.body.trangThai === 'TRUNG_CUA_TAT' && ct20W.body.maHs === '85011049'
    && ctVoNhua.body.trangThai === 'TRUNG_CUA_TAT' && ctVoNhua.body.maHs === '39269099'
    && ctVoNhuaBiChan.body.trangThai !== 'TRUNG_CUA_TAT',
    JSON.stringify({ ct500W: ct500W.body.trangThai, ct20W: ct20W.body.maHs, ctVoNhua: ctVoNhua.body.maHs, ctVoNhuaBiChan: ctVoNhuaBiChan.body.trangThai }));

  const b0Voucher = await goiBuoc0D1('Voucher ăn uống KFC 100k dùng tại cửa hàng');
  const b0Rong = await goiBuoc0D1('phụ kiện');
  const b0DayChuyen = await goiBuoc0D1('球阀 生产线用');
  ca('D1 /buoc0 chan phi hang hoa, chuoi rong nghia va hau to day chuyen/phu tung',
    b0Voucher.cauTruyVanCuaA === null && b0Voucher.laPhiHangHoa === true
    && b0Rong.cauTruyVanCuaA === null
    && b0DayChuyen.cauTruyVanCuaA === null,
    JSON.stringify({ b0Voucher, b0Rong, b0DayChuyen }));

  const resGoiSaiKieu = await daoWorker.fetch(new Request('https://dao.internal/goi', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenDaoTest}` },
    body: JSON.stringify({ dsNhom4: 123 }),
  }), { DB: dbTheoDao.dao_4_goi_bac, DAO_BEARER_TOKEN: tokenDaoTest });
  ca('dao-worker /goi tra 400 thay vi 500 khi dsNhom4 khong phai mang', resGoiSaiKieu.status === 400);

  // Kiem /goi-nhom va /thue qua cua-worker -> dao-worker -> D1
  const resGoiNhom = await cuaWorker.fetch(new Request('https://cua.example/goi-nhom', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer cua-bi-mat-test-cf2' },
    body: JSON.stringify({ n4: '3926' }),
  }), envCuaD1);
  const bodyGoiNhom = await resGoiNhom.json();
  ca('D1 dau-cuoi /goi-nhom 3926 tra soCau > 0 va lienQuan', resGoiNhom.status === 200 && bodyGoiNhom.n4 === '3926' && bodyGoiNhom.soCau > 0 && Array.isArray(bodyGoiNhom.lienQuan));

  // Kiem du phong chéo D1 qua URL_10_TAI_KHOAN_JSON (tk3 loi HTTP 500 -> tu dong chuyen sang tk4)
  const dsUrl = {};
  for (const [daoId, def] of Object.entries(SO_DO_5_DAO_CF)) {
    for (const tk of def.taiKhoan) dsUrl[tk] = `https://${tk}.oz.example`;
  }
  const resUrlFailover = await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer cua-bi-mat-test-cf2' },
    body: JSON.stringify({ ten: 'máy bơm nước ly tâm' }),
  }), {
    BAN_DU_LIEU: outCf2.manifest.bundleSha,
    CUA_BEARER_TOKEN: 'cua-bi-mat-test-cf2',
    DAO_BEARER_TOKEN: tokenDaoTest,
    URL_10_TAI_KHOAN_JSON: JSON.stringify(dsUrl),
    __FETCH: async (urlStr, init) => {
      const u = new URL(urlStr);
      const tk = u.hostname.split('.')[0];
      if (tk === 'tk3') return new Response('overload', { status: 500 });
      const daoEntry = Object.entries(SO_DO_5_DAO_CF).find(([, def]) => def.taiKhoan.includes(tk));
      return daoWorker.fetch(new Request(urlStr, init), {
        DB: dbTheoDao[daoEntry[0]],
        DAO_ID: daoEntry[0],
        TAI_KHOAN: tk,
        DAO_BEARER_TOKEN: tokenDaoTest,
      });
    },
  });
  const bodyUrlFailover = await resUrlFailover.json();
  const vetD2Fail = (bodyUrlFailover.vet || []).find((v) => v.dao === 'dao_2_chi_muc');
  ca('D1 dau-cuoi cua-worker qua URL HTTPS tu dong chuyenBan khi tk3 tra HTTP 500',
    resUrlFailover.status === 200 && bodyUrlFailover.ungVien4So.some((x) => x.ma4 === '8413') && (!vetD2Fail || vetD2Fail.chuyenBan === 1 || vetD2Fail.tk === 'tk4'));

  // 11. Kiem hop dong CLI scripts/cloudflare/xuat-sql-d1-5-dao.mjs
  const cliSqlOut = execFileSync(process.execPath, [
    path.join(GOC, 'scripts/cloudflare/xuat-sql-d1-5-dao.mjs'),
    '--tu-goi', goiDayDuCf2,
    '--ra', path.join(tmpDir, 'cli-sql-out'),
    '--json',
  ], { cwd: GOC, encoding: 'utf8' });
  const cliSqlJson = JSON.parse(cliSqlOut);
  ca('CLI xuat-sql-d1-5-dao.mjs chay --tu-goi --ra --json EXIT=0', cliSqlJson.ok === true && cliSqlJson.keHoach?.bundleSha === outCf2.manifest.bundleSha);

  const cliSqlBadFlag = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/xuat-sql-d1-5-dao.mjs'), '--co-la'], { cwd: GOC, encoding: 'utf8' });
  ca('CLI xuat-sql-d1-5-dao.mjs tu choi co la voi EXIT=2', cliSqlBadFlag.status === 2);

  const cliSqlBadPath = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/xuat-sql-d1-5-dao.mjs'), '--tu-goi', goiDayDuCf2, '--ra', './sql-tam'], { cwd: GOC, encoding: 'utf8' });
  ca('CLI xuat-sql-d1-5-dao.mjs chan ghi vao trong repo voi EXIT=2', cliSqlBadPath.status === 2 && !fs.existsSync(path.join(GOC, 'sql-tam')));

  // 12. Chặng CF-3: Kiem tra nang cap chi muc giu dau + IDF + menh de / + truy van khong dau qua D1 & CLI doi chung song song
  const bayChuotD1 = await goiTraD1('Bẫy chuột / Nhựa / Bẫy chuột');
  const giayNuD1 = await goiTraD1('Giày thể thao nữ / None / None');
  const dayCauCaD1 = await goiTraD1('Dây dù câu cá / None / Câu cá');
  const banCaoRauD1 = await goiTraD1('Bàn cạo râu / Thép / Vệ sinh cá nhân');
  const vanTieuNamD1 = await goiTraD1('Van cảm ứng tiểu nam âm tường / Thép hợp kim / Van xả tiểu nam âm tường');
  const khongDauBomD1 = await goiTraD1('may bom nuoc ly tam');

  ca('D1 dau-cuoi CF-3: bay chuot -> 3926, giay -> 6402..6404 (khong dinh giay Ch.48), cau ca -> 9507, cao rau -> 8212, van -> 8481, khong dau -> 8413',
    bayChuotD1.body.ungVien4So.some((x) => x.ma4 === '3926')
    && giayNuD1.body.ungVien4So.some((x) => ['6402', '6403', '6404', '6405'].includes(x.ma4))
    && dayCauCaD1.body.ungVien4So.some((x) => x.ma4 === '9507')
    && banCaoRauD1.body.ungVien4So.some((x) => x.ma4 === '8212')
    && vanTieuNamD1.body.ungVien4So.some((x) => x.ma4 === '8481')
    && khongDauBomD1.body.ungVien4So.some((x) => x.ma4 === '8413'),
    JSON.stringify({
      bayChuot: bayChuotD1.body.ungVien4So.slice(0, 5).map((x) => x.ma4),
      giay: giayNuD1.body.ungVien4So.slice(0, 5).map((x) => x.ma4),
      cauCa: dayCauCaD1.body.ungVien4So.slice(0, 5).map((x) => x.ma4),
      caoRau: banCaoRauD1.body.ungVien4So.slice(0, 5).map((x) => x.ma4),
      van: vanTieuNamD1.body.ungVien4So.slice(0, 5).map((x) => x.ma4),
      khongDau: khongDauBomD1.body.ungVien4So.slice(0, 5).map((x) => x.ma4),
    }));

  const kqDoiChungD1 = await doiChungSongSongBoChuan5Dao({
    thuMucGoc: GOC,
    gioiHanCa: 8,
    nguongToiThieu: 5,
    goiTraTuyChon: async (ten) => (await goiTraD1(ten)).body,
  });
  ca('doiChungSongSongBoChuan5Dao chay qua D1 SQLite tra du bao cao (trungNha va trungCf)',
    kqDoiChungD1.tongCa === 8 && kqDoiChungD1.trungNha === 8 && kqDoiChungD1.trungCf >= 5,
    JSON.stringify(kqDoiChungD1));

  const cliDoiChungOut = execFileSync(process.execPath, [
    path.join(GOC, 'scripts/cloudflare/doi-chung-song-song-5-dao.mjs'),
    '--gioi-han', '5',
    '--nguong', '4',
    '--bao-cao', path.join(tmpDir, 'bao-cao-cf3.json'),
    '--json',
  ], { cwd: GOC, encoding: 'utf8' });
  const cliDoiChungJson = JSON.parse(cliDoiChungOut);
  ca('CLI doi-chung-song-song-5-dao.mjs chay --gioi-han 5 --nguong 4 --bao-cao --json EXIT=0',
    cliDoiChungJson.ok === true && cliDoiChungJson.doiChung?.tongCa === 5 && fs.existsSync(path.join(tmpDir, 'bao-cao-cf3.json')));

  const cliDcBadFlag = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/doi-chung-song-song-5-dao.mjs'), '--co-la'], { cwd: GOC, encoding: 'utf8' });
  ca('CLI doi-chung-song-song-5-dao.mjs tu choi co la voi EXIT=2', cliDcBadFlag.status === 2);

  const cliDcBadRepo = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/doi-chung-song-song-5-dao.mjs'), '--bao-cao', './bao-cao-tam.json'], { cwd: GOC, encoding: 'utf8' });
  ca('CLI doi-chung-song-song-5-dao.mjs chan ghi vao trong repo voi EXIT=2', cliDcBadRepo.status === 2 && !fs.existsSync(path.join(GOC, 'bao-cao-tam.json')));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`test-cloudflare-5-dao: ${xanh} passed, ${do_} failed`);
if (do_ > 0) process.exit(1);
