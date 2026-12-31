#!/usr/bin/env node
/**
 * scripts/test-cloudflare-5-dao.mjs
 * Bo kiem thu cho khung 5 dao Cloudflare (lib/cloudflare/nam-dao-cf.js, cloudflare/5-dao/cua-worker.mjs,
 * va CLI scripts/cloudflare/dong-goi-5-dao.mjs). Khong LLM, khong mang, khong ghi vao repo.
 */

import './test-isolate-data.mjs';
import './ghim-xang-dau-2026.mjs';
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
  SCHEMA_D1_SO_BONG_SQL,
  SO_DO_5_DAO_CF,
  BANG_DINH_TUYEN_16_API_CF,
  CHE_DO_CHUYEN_TAI_HOP_LE,
  chonBanSaoTheoBam,
  tinhCacheControlDenNuaDemVn,
  phanTuyenBien5Dao,
  kiemPhu16ApiCf,
  truyVanDao3TuChiMuc,
  dongGoi5DaoCloudflare,
  chieuThueDao5TheoThoiDiem,
  phanLoaiVaNapSoBong5Dao,
  xuatSqlD1Cho5Dao,
  taoDanhSachTruyVan5Dao,
  trichChuoiEvidenceCf: trichChuoiEvidenceCfLocal,
  gopVanBanEvidenceCf: gopVanBanEvidenceCfLocal,
  laChuoiRongNghiaCf: laChuoiRongNghiaCfLocal,
  dieuPhoiCua5Dao,
  taoBoThucThi5DaoCucBo,
  kiemDoiChung5DaoVoiNha,
  doiChungSongSongBoChuan5Dao,
} = require('../lib/cloudflare/nam-dao-cf.js');
const { chu: docCauLuatNha } = require('../lib/tri-thuc/ghim-toa-do');
const { ducMucTuDienChuan, traCuaTatTuDienChuan } = require('../lib/tri-thuc/tu-dien-chuan-dau-ra');
const { buildTaxLookup } = require('../lib/tax-lookup');
const { dataPath } = require('../lib/data-paths');
const { thongTinNutBieu } = require('../lib/tri-thuc/bac-bieu');
const { taxData } = require('../lib/data');

const cuaModule = await import(pathToFileURL(path.join(GOC, 'cloudflare/5-dao/cua-worker.mjs')).href);
const cuaWorker = cuaModule.default;
const daoModule = await import(pathToFileURL(path.join(GOC, 'cloudflare/5-dao/dao-worker.mjs')).href);
const daoWorker = daoModule.default;
const { trichChuoiEvidenceCf, gopVanBanEvidenceCf, laChuoiRongNghia } = daoModule;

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
    tranByteMoiTep: 32000,
    tranDongMoiDot: 500,
  });
  const tatCaTepSql = Object.entries(keHoachCf2.dao).flatMap(([daoId, info]) => info.dsTep.map((rel) => path.join(sqlDirCf2, daoId, rel)));
  const maxByteThuc = Math.max(...tatCaTepSql.map((f) => fs.statSync(f).size));
  const soDotDao2 = keHoachCf2.dao.dao_2_chi_muc.soDot;
  ca('xuatSqlD1Cho5Dao tach nhieu dot (<= 500 dong/dot) va moi tep SQL <= 32000 byte UTF-8', soDotDao2 > 2 && maxByteThuc > 0 && maxByteThuc <= 32000, `soDotDao2=${soDotDao2}, maxByte=${maxByteThuc}`);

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

  // 12. Chang CF-4: phan tuyen bien cong khai, tuong bao mat .120, kep tran nua dem VN, chay bong, fail-open
  const phu16 = kiemPhu16ApiCf({ thuMucGoc: GOC });
  ca('CF-4 kiemPhu16ApiCf khop 16/16 tep api/*.js thuc te', phu16.dat === true && phu16.soTepThucTe === 16 && phu16.soTepTrongBang === 16);

  const cc29 = tinhCacheControlDenNuaDemVn(Date.parse('2026-12-31T16:59:30.000Z'), 86400, 3600);
  const ccZero = tinhCacheControlDenNuaDemVn(Date.parse('2026-12-31T16:59:59.500Z'), 86400, 3600);
  ca('CF-4 tinhCacheControlDenNuaDemVn kep tran truoc 23:59:59+07:00 va no-store o 0.5s cuoi',
    cc29 === 'public, max-age=29'
    && cc29 === cuaModule.tinhCacheControlDenNuaDemVn(Date.parse('2026-12-31T16:59:30.000Z'), 86400, 3600)
    && ccZero === 'no-store'
    && CHE_DO_CHUYEN_TAI_HOP_LE.includes('BAT_CONG_KHAI'));

  const ptAuth = phanTuyenBien5Dao({
    method: 'GET',
    pathname: '/api/tax',
    search: '?hs=84137099',
    headers: { Authorization: 'Bearer bi-mat' },
    cheDoChuyenTai: 'BAT_CONG_KHAI',
  });
  const ptAuthCua = cuaModule.phanTuyenBien5Dao({
    method: 'GET',
    pathname: '/api/tax',
    search: '?hs=84137099',
    headers: { Authorization: 'Bearer bi-mat' },
    cheDoChuyenTai: 'BAT_CONG_KHAI',
  });
  ca('CF-4 phanTuyenBien5Dao chan Authorization ve NOI_BO_120_RIENG_TU va khop parity voi cua-worker',
    ptAuth.tang === 'NOI_BO_120_RIENG_TU'
    && ptAuth.hanhDong === 'DI_THANG_120_KHONG_DEM'
    && ptAuth.cacheControl === 'private, no-store'
    && JSON.stringify(ptAuth) === JSON.stringify(ptAuthCua));

  // Don 2 ghi chu nho tu audit CF-3: RE_THONG_SO_PHI_MODEL khong con co g & dao 3 bo nho khop D1
  const maNguonDaoWorker = fs.readFileSync(path.join(GOC, 'cloudflare/5-dao/dao-worker.mjs'), 'utf8');
  ca('CF-4 RE_THONG_SO_PHI_MODEL trong dao-worker.mjs khong con co g tren .test()',
    /const RE_THONG_SO_PHI_MODEL = \/.*\/iu;/.test(maNguonDaoWorker));

  const d3BoNho = truyVanDao3TuChiMuc(outCf2.boNho.dao3, ['máy bơm nước ly tâm']);
  const d3D1Res = await daoWorker.fetch(new Request('https://dao.internal/do-thi', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenDaoTest}` },
    body: JSON.stringify({ dsTruyVan: ['máy bơm nước ly tâm'] }),
  }), { DB: dbTheoDao.dao_3_do_thi, DAO_BEARER_TOKEN: tokenDaoTest });
  const d3D1Body = await d3D1Res.json();
  const d3D1Ls = (d3D1Body.ungVien || []).filter((x) => x.kenh === 'K_LOAI_TRU_DO_THI').map((x) => `${x.ma4}:${x.diem}`);
  const d3MemLs = (d3BoNho.dsLoaiTru || []).map((x) => `${x.ma4}:${x.diem}`);
  ca('CF-4 truyVanDao3TuChiMuc bo nho khop 100/100 K_LOAI_TRU_DO_THI voi D1 dao-worker',
    JSON.stringify(d3MemLs) === JSON.stringify(d3D1Ls),
    JSON.stringify({ d3MemLs, d3D1Ls }));

  // Endpoint /suc-khoe-5-dao
  const resSk5NoAuth = await cuaWorker.fetch(new Request('https://cua.example/suc-khoe-5-dao'), envCuaD1);
  const resSk5Ok = await cuaWorker.fetch(new Request('https://cua.example/suc-khoe-5-dao', {
    headers: { authorization: 'Bearer cua-bi-mat-test-cf2' },
  }), envCuaD1);
  const bodySk5Ok = await resSk5Ok.json();
  ca('CF-4 GET /suc-khoe-5-dao chan 401 khi thieu token va tra 200 ok=true du 5/5 dao khi co token',
    resSk5NoAuth.status === 401
    && resSk5Ok.status === 200
    && bodySk5Ok.ok === true
    && Array.isArray(bodySk5Ok.namDao)
    && bodySk5Ok.namDao.length === 5
    && bodySk5Ok.namDao.every((d) => d.ok));

  // Mock origin .120 de test CHI_TRUC_TIEP, BONG_5_DAO, BAT_CONG_KHAI va fail-open
  const originLog = [];
  const mockOriginFetch = async (urlStr, init = {}) => {
    const u = new URL(urlStr);
    const hdrObj = {};
    if (init.headers && typeof init.headers.forEach === 'function') {
      init.headers.forEach((v, k) => { hdrObj[k.toLowerCase()] = v; });
    }
    originLog.push({ path: u.pathname + u.search, method: init.method || 'GET', headers: hdrObj });
    if (u.pathname === '/api/tax' && u.searchParams.get('hs') === '00000000') {
      return new Response(JSON.stringify({ found: false }), {
        status: 404,
        headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600', 'cache-tag': 'sai-tag', etag: '"e1"' },
      });
    }
    if (u.pathname === '/api/tax') {
      if (String(init.method || 'GET').toUpperCase() === 'OPTIONS') {
        return new Response(null, {
          status: 200,
          headers: { 'access-control-allow-origin': 'https://app.uythacnhapkhau.com', vary: 'Origin' },
        });
      }
      return new Response(JSON.stringify({ found: true, hsCode: u.searchParams.get('hs') }), {
        status: 200,
        headers: { 'content-type': 'application/json', vary: 'Origin' },
      });
    }
    if (u.pathname === '/api/dataset' && u.searchParams.get('resource') === 'legal_status' && u.searchParams.get('so')) {
      return new Response(JSON.stringify({ found: false }), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      });
    }
    if (u.pathname === '/api/dataset' && u.searchParams.get('resource') === 'products' && u.searchParams.get('stats')) {
      return new Response(JSON.stringify({ total: 100 }), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=3600' },
      });
    }
    if (u.pathname === '/api/dataset' && u.searchParams.get('resource') === 'chapters') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=120' },
      });
    }
    return new Response(JSON.stringify({ ok: true, fromOrigin: true, path: u.pathname }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  // Che do CHI_TRUC_TIEP: public tax co Cache-Tag + ACAO=*, Authorization bi private no-store, 404 bi xoa Cache-Tag
  const envChiTrucTiep = {
    ...envCuaD1,
    CHE_DO_CHUYEN_TAI: 'CHI_TRUC_TIEP',
    ORIGIN_120_URL: 'https://origin-120.internal',
    __NOW_MS: Date.parse('2026-12-31T16:59:30.000Z'),
    __FETCH_ORIGIN: mockOriginFetch,
  };
  const rTaxPub = await cuaWorker.fetch(new Request('https://hs-kb.example/api/tax?hs=84137099'), envChiTrucTiep);
  const rTaxAuth = await cuaWorker.fetch(new Request('https://hs-kb.example/api/tax?hs=84137099', {
    headers: { authorization: 'Bearer khach-noi-bo', origin: 'https://evil.example' },
  }), envChiTrucTiep);
  const rTax404 = await cuaWorker.fetch(new Request('https://hs-kb.example/api/tax?hs=00000000'), envChiTrucTiep);
  ca('CF-4 CHI_TRUC_TIEP: /api/tax khuyet danh co Cache-Tag+ACAO=*; Authorization ep private,no-store; 404 xoa Cache-Tag',
    rTaxPub.status === 200
    && rTaxPub.headers.get('access-control-allow-origin') === '*'
    && rTaxPub.headers.get('cache-control') === 'public, max-age=29'
    && rTaxPub.headers.get('cache-tag') === 'hs-public-data, hs-tax, hs-tax-8413'
    && !rTaxPub.headers.get('vary')
    && rTaxAuth.status === 200
    && rTaxAuth.headers.get('cache-control') === 'private, no-store'
    && !rTaxAuth.headers.get('cache-tag')
    && rTax404.status === 404
    && rTax404.headers.get('cache-control') === 'no-store'
    && !rTax404.headers.get('cache-tag')
    && !rTax404.headers.get('etag'));

  // Che do BONG_5_DAO: suggest khuyet danh chay bong qua waitUntil; suggest co Authorization khong chay bong
  const shadowRecords = [];
  const waitPromises = [];
  const envBong = {
    ...envCuaD1,
    CHE_DO_CHUYEN_TAI: 'BONG_5_DAO',
    ORIGIN_120_URL: 'https://origin-120.internal',
    __FETCH_ORIGIN: mockOriginFetch,
    __SO_BONG_5_DAO: { ghi: async (r) => { shadowRecords.push(r); } },
  };
  const ctxMock = { waitUntil: (p) => waitPromises.push(p) };
  const rSuggestPub = await cuaWorker.fetch(new Request('https://hs-kb.example/api/suggest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'máy bơm nước ly tâm' }),
  }), envBong, ctxMock);
  const rSuggestAuth = await cuaWorker.fetch(new Request('https://hs-kb.example/api/suggest', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer khach-noi-bo' },
    body: JSON.stringify({ description: 'máy bơm nước ly tâm' }),
  }), envBong, ctxMock);
  await Promise.all(waitPromises);
  const bodySuggestPub = await rSuggestPub.json();
  ca('CF-4 BONG_5_DAO: POST /api/suggest khuyet danh tra origin va ghi bong 8413; co Authorization khong ghi bong',
    rSuggestPub.status === 200
    && bodySuggestPub.fromOrigin === true
    && rSuggestAuth.status === 200
    && shadowRecords.length === 1
    && shadowRecords[0].top5.includes('8413'));

  // Che do BAT_CONG_KHAI: /api/v2/cf-tra va /api/search?che_do=cf_5_dao phuc vu tu D1; POST /api/suggest tien loc; fail-open khi D1 hong
  const envCongKhai = {
    ...envCuaD1,
    CHE_DO_CHUYEN_TAI: 'BAT_CONG_KHAI',
    ORIGIN_120_URL: 'https://origin-120.internal',
    __FETCH_ORIGIN: mockOriginFetch,
  };
  const qBomEnc = encodeURIComponent('máy bơm nước ly tâm');
  const rV2CfTra = await cuaWorker.fetch(new Request(`https://hs-kb.example/api/v2/cf-tra?q=${qBomEnc}`), envCongKhai);
  const bodyV2CfTra = await rV2CfTra.json();
  const rSearch5Dao = await cuaWorker.fetch(new Request(`https://hs-kb.example/api/search?q=${qBomEnc}&che_do=cf_5_dao`), envCongKhai);
  const bodySearch5Dao = await rSearch5Dao.json();

  originLog.length = 0;
  const rSuggestTienLoc = await cuaWorker.fetch(new Request('https://hs-kb.example/api/suggest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'máy bơm nước ly tâm' }),
  }), envCongKhai);
  const logTienLoc = originLog.find((l) => l.path === '/api/suggest');

  const envHongD1 = {
    ...envCongKhai,
    tk3: { fetch: async () => new Response('down', { status: 503 }) },
    tk4: { fetch: async () => new Response('down', { status: 503 }) },
    tk5: { fetch: async () => new Response('down', { status: 503 }) },
    tk6: { fetch: async () => new Response('down', { status: 503 }) },
  };
  const rFailOpen = await cuaWorker.fetch(new Request(`https://hs-kb.example/api/v2/cf-tra?q=${encodeURIComponent('máy bơm nước')}`), envHongD1);
  const bodyFailOpen = await rFailOpen.json();

  ca('CF-4 BAT_CONG_KHAI: /api/v2/cf-tra + /api/search cf_5_dao phuc vu D1; POST tien loc header; fail-open ve .120 khi D1 loi',
    rV2CfTra.status === 200
    && bodyV2CfTra.nguon === 'cf-5-dao'
    && bodyV2CfTra.ungVien4So.some((x) => x.ma4 === '8413')
    && rSearch5Dao.status === 200
    && bodySearch5Dao.nguon === 'cf-5-dao'
    && rSuggestTienLoc.status === 200
    && Boolean(logTienLoc?.headers?.['x-oz-cf-ung-vien-4so']?.includes('8413'))
    && rFailOpen.status === 200
    && bodyFailOpen.fromOrigin === true);

  // CLI kiem-van-hanh-5-dao.mjs
  const cliVhOut = execFileSync(process.execPath, [
    path.join(GOC, 'scripts/cloudflare/kiem-van-hanh-5-dao.mjs'),
    '--bao-cao', path.join(tmpDir, 'bao-cao-van-hanh.json'),
    '--json',
  ], { cwd: GOC, encoding: 'utf8' });
  const cliVhJson = JSON.parse(cliVhOut);
  const cliVhBadFlag = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/kiem-van-hanh-5-dao.mjs'), '--co-la'], { cwd: GOC, encoding: 'utf8' });
  const cliVhBadRepo = spawnSync(process.execPath, [path.join(GOC, 'scripts/cloudflare/kiem-van-hanh-5-dao.mjs'), '--bao-cao', './khong-duoc-ghi.json'], { cwd: GOC, encoding: 'utf8' });
  ca('CLI kiem-van-hanh-5-dao.mjs EXIT=0 va chan co la / ghi vao repo EXIT=2',
    cliVhJson.ok === true
    && cliVhJson.phu16Api?.dat === true
    && cliVhJson.maTranPhanTuyen?.soLoi === 0
    && cliVhJson.maTranPhanTuyen?.tongCa === 32
    && fs.existsSync(path.join(tmpDir, 'bao-cao-van-hanh.json'))
    && cliVhBadFlag.status === 2
    && cliVhBadRepo.status === 2
    && !fs.existsSync(path.join(GOC, 'khong-duoc-ghi.json')));

  // 13. Hoi quy CF-4 V2: bao toan no-store/private tu origin, trailing slash, dataset kin, extract_specs, OPTIONS CORS, trang goc/robots.txt
  const rLegalMiss = await cuaWorker.fetch(new Request('https://hs-kb.example/api/dataset?resource=legal_status&so=999-MISS'), envChiTrucTiep);
  const rProdStats = await cuaWorker.fetch(new Request('https://hs-kb.example/api/dataset?resource=products&stats=1'), envChiTrucTiep);
  const rOriginPrivate = await cuaWorker.fetch(new Request('https://hs-kb.example/api/dataset?resource=chapters'), envChiTrucTiep);
  ca('CF-4 V2 giu nguyen no-store (legal_status?so=) va private (products?stats=1, origin private), khong ghi de public hay Cache-Tag',
    rLegalMiss.status === 200
    && rLegalMiss.headers.get('cache-control') === 'no-store'
    && !rLegalMiss.headers.get('cache-tag')
    && rProdStats.status === 200
    && rProdStats.headers.get('cache-control') === 'private, max-age=3600'
    && !rProdStats.headers.get('cache-tag')
    && rOriginPrivate.status === 200
    && rOriginPrivate.headers.get('cache-control') === 'private, max-age=120'
    && !rOriginPrivate.headers.get('cache-tag'));

  const rSlashDemand = await cuaWorker.fetch(new Request('https://hs-kb.example/api/dataset/?resource=demand'), envCongKhai);
  const rTrademark = await cuaWorker.fetch(new Request('https://hs-kb.example/api/dataset?resource=trademark'), envCongKhai);
  originLog.length = 0;
  const rExtractSpecs = await cuaWorker.fetch(new Request('https://hs-kb.example/api/classify?mode=extract_specs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'may bom nuoc' }),
  }), envCongKhai);
  const logExtract = originLog.find((l) => l.path.startsWith('/api/classify'));
  ca('CF-4 V2 chan trailing slash (/api/dataset/?resource=demand), resource kin (trademark) va mode=extract_specs ve .120 private,no-store',
    rSlashDemand.headers.get('cache-control') === 'private, no-store'
    && rTrademark.headers.get('cache-control') === 'private, no-store'
    && rExtractSpecs.headers.get('cache-control') === 'private, no-store'
    && !logExtract?.headers?.['x-oz-cf-ung-vien-4so']);

  const rOptTat = await cuaWorker.fetch(new Request('https://hs-kb.example/api/tax?hs=84137099', {
    method: 'OPTIONS',
    headers: { origin: 'https://evil.example' },
  }), { ...envChiTrucTiep, CHE_DO_CHUYEN_TAI: 'TAT' });
  const rOptAuth = await cuaWorker.fetch(new Request('https://hs-kb.example/api/tax?hs=84137099', {
    method: 'OPTIONS',
    headers: { origin: 'https://evil.example', 'access-control-request-headers': 'content-type, authorization' },
  }), envChiTrucTiep);
  const rOptPub = await cuaWorker.fetch(new Request('https://hs-kb.example/api/tax?hs=84137099', {
    method: 'OPTIONS',
    headers: { origin: 'https://public-client.example' },
  }), envChiTrucTiep);
  const rRoot = await cuaWorker.fetch(new Request('https://hs-kb.example/'), envChiTrucTiep);
  const rRobots = await cuaWorker.fetch(new Request('https://hs-kb.example/robots.txt'), envChiTrucTiep);
  ca('CF-4 V2 OPTIONS theo lib/cors.js (TAT & ACRH=authorization ve .120; cong khai khuyet danh tra 204 ACAO=*) + GET / va /robots.txt khong bi 405',
    rOptTat.status === 200
    && rOptTat.headers.get('access-control-allow-origin') === 'https://app.uythacnhapkhau.com'
    && rOptAuth.status === 200
    && rOptAuth.headers.get('access-control-allow-origin') === 'https://app.uythacnhapkhau.com'
    && rOptAuth.headers.get('cache-control') === 'private, no-store'
    && rOptPub.status === 204
    && rOptPub.headers.get('access-control-allow-origin') === '*'
    && rRoot.status === 200
    && rRobots.status === 200);

  // 14. Item 5 (#2962): Full GET /api/tax parity trong Dao 5 + vach da 31/12/2026 -> 01/01/2027 + origin ACFTA + 6-so subheading
  const row5810Sample = Object.values(taxData).find((r) => r.vat === '5/8/10' && !String(r.giam_vat || '').trim());
  const row0CnSample = Object.values(taxData).find((r) => r.acfta === '0 (-CN)' && r.mfn && Number(r.mfn) > 0);
  const dsChuongItem5 = [...new Set([
    '27',
    '39',
    '84',
    row5810Sample ? row5810Sample.hs.slice(0, 2) : '12',
    row0CnSample ? row0CnSample.hs.slice(0, 2) : '11',
  ])];
  const goiItem5 = path.join(tmpDir, 'goi-item5');
  const outItem5 = dongGoi5DaoCloudflare({
    thuMucGoc: GOC,
    thuMucRa: goiItem5,
    dsChuong: dsChuongItem5,
    ngayThamChieu: '2026-12-09',
  });
  const sqlItem5 = path.join(tmpDir, 'sql-item5');
  xuatSqlD1Cho5Dao({ thuMucGoi: goiItem5, thuMucSqlRa: sqlItem5 });
  const schemaItem5 = fs.readFileSync(path.join(sqlItem5, 'schema-d1.sql'), 'utf8');
  const sqliteD5 = new DatabaseSync(':memory:');
  napSqlDaoVaoSqlite({ sqliteDb: sqliteD5, schemaSql: schemaItem5, thuMucDao: path.join(sqlItem5, 'dao_5_thue_chinh_sach') });
  const dbD5 = taoD1GiaLap(sqliteD5);

  const pack3926 = outItem5.boNho.dao5Map.get('39269099');
  const api3926 = buildTaxLookup('39269099', { origin: 'CN' });
  const truongParity = [
    'found', 'hsCode', 'nameVi', 'nameEn', 'unitVi', 'dvtEn', 'phienBan',
    'taxNkTt', 'taxNkPreferential', 'taxAcfta', 'taxVat', 'vatReduction', 'acfta',
    'fta', 'canCu', 'canCuChiTiet', 'policyByHs', 'policyLevel', 'policyStatus',
    'hasPolicyWarning', 'hasActionablePolicy', 'policyLines', 'vanBanQuanLy',
    'warnings', 'tariff', 'breadcrumb',
  ];
  const duTruongParity = truongParity.every((f) => (api3926[f] === undefined ? true : pack3926?.[f] !== undefined));
  const giu5TruongCu = Boolean(
    pack3926?.hsCode === '39269099'
    && pack3926?.taxNkPreferential === api3926.taxNkPreferential
    && pack3926?.vatRate === '8'
    && pack3926?.vatReduced === true
    && typeof pack3926?.policyCount === 'number',
  );
  ca('Item 5: dao5Rows mang du truong GET /api/tax va giu nguyen 5 truong tom tat cu', duTruongParity && giu5TruongCu,
    JSON.stringify({ duTruongParity, vatRate: pack3926?.vatRate, vatReduced: pack3926?.vatReduced, policyCount: pack3926?.policyCount }));

  const envCuaItem5 = {
    BAN_DU_LIEU: outItem5.manifest.bundleSha,
    CUA_BEARER_TOKEN: 'cua-item5-token',
    DAO_BEARER_TOKEN: tokenDaoTest,
    tk9: {
      fetch: (req) => daoWorker.fetch(req, {
        DB: dbD5,
        DAO_ID: 'dao_5_thue_chinh_sach',
        TAI_KHOAN: 'tk9',
        DAO_BEARER_TOKEN: tokenDaoTest,
      }),
    },
    tk10: {
      fetch: (req) => daoWorker.fetch(req, {
        DB: dbD5,
        DAO_ID: 'dao_5_thue_chinh_sach',
        TAI_KHOAN: 'tk10',
        DAO_BEARER_TOKEN: tokenDaoTest,
      }),
    },
  };
  const goiCuaThue = async (payload) => {
    const r = await cuaWorker.fetch(new Request('https://cua.example/thue', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer cua-item5-token' },
      body: JSON.stringify(payload),
    }), envCuaItem5);
    return { status: r.status, body: await r.json() };
  };
  const boGoiItem5 = taoBoThucThi5DaoCucBo({ boNho: outItem5.boNho, thuMucGoc: GOC });

  const tsTruoc = Date.parse('2026-12-31T16:59:59.000Z');
  const tsSau = Date.parse('2026-12-31T17:00:00.000Z');

  // 14a. Vat 8/10, 5/8/10 va mfnTemporary 27101224 qua vach da 31/12/2026 -> 01/01/2027 (+07:00) tren ca Worker lan Cuc bo
  const w810Truoc = await goiCuaThue({ maHs: '39269099', nowMs: tsTruoc });
  const w810Sau = await goiCuaThue({ maHs: '39269099', nowMs: tsSau });
  const l810Sau = await boGoiItem5('dao_5_thue_chinh_sach', 'tk9', { maHs: '39269099', nowMs: tsSau });
  ca('Item 5: VAT 8/10 lat 8 -> 10 dung 00:00:00+07:00 01/01/2027 tren ca dao-worker/cua-worker lan cuc bo',
    w810Truoc.body.thue?.vatRate === '8'
    && w810Truoc.body.thue?.vatReduced === true
    && w810Sau.body.thue?.vatRate === '10'
    && w810Sau.body.thue?.vatReduced === false
    && w810Sau.body.thue?.vatReduction?.rate === '10'
    && w810Sau.body.thue?.vatReduction?.reduced === false
    && w810Sau.body.thue?.vatReduction?.eligible === false
    && l810Sau.thue?.vatRate === '10'
    && l810Sau.thue?.vatReduction?.eligible === false);

  if (row5810Sample) {
    const w5810Truoc = await goiCuaThue({ maHs: row5810Sample.hs, nowMs: tsTruoc });
    const w5810Sau = await goiCuaThue({ maHs: row5810Sample.hs, nowMs: tsSau });
    const l5810Sau = await boGoiItem5('dao_5_thue_chinh_sach', 'tk9', { maHs: row5810Sample.hs, nowMs: tsSau });
    ca(`Item 5: VAT 5/8/10 (${row5810Sample.hs}) muc cao nhat 10 o ca hai phia, sau giao thua VN cau ghi chu bo muc 8`,
      w5810Truoc.body.thue?.vatRate === '10'
      && w5810Truoc.body.thue?.vatReduced === false
      && w5810Truoc.body.thue?.vatReduction?.rate === '10'
      && w5810Sau.body.thue?.vatRate === '10'
      && w5810Sau.body.thue?.vatReduced === false
      && w5810Sau.body.thue?.vatReduction?.eligible === null
      && /^Còn các mức 5\u0025, 10\u0025/.test(w5810Sau.body.thue?.vatReduction?.noteVi || '')
      && l5810Sau.thue?.vatRate === '10');
  }

  const w2710Truoc = await goiCuaThue({ maHs: '27101224', nowMs: tsTruoc });
  const w2710Sau = await goiCuaThue({ maHs: '27101224', nowMs: tsSau });
  const l2710Sau = await boGoiItem5('dao_5_thue_chinh_sach', 'tk9', { maHs: '27101224', nowMs: tsSau });
  ca('Item 5: 27101224 mfnTemporary het han 31/12/2026 -> bo mfnTemporary va tra mfnTemporaryNote HET_HAN',
    w2710Truoc.body.thue?.mfnTemporary?.rate === '0'
    && w2710Truoc.body.thue?.mfnTemporary?.validUntil === '2026-12-31'
    && w2710Sau.body.thue?.mfnTemporary === undefined
    && w2710Sau.body.thue?.mfnTemporaryNote?.status === 'HET_HAN'
    && w2710Sau.body.thue?.mfnTemporaryNote?.validUntil === '2026-12-31'
    && w2710Sau.body.thue?.mfnTemporaryNote?.baseRate === w2710Truoc.body.thue?.taxNkPreferential
    && l2710Sau.thue?.mfnTemporary === undefined
    && l2710Sau.thue?.mfnTemporaryNote?.status === 'HET_HAN');

  // 14a2. #3460 (54/2026/NQ-CP): mfnTemporary.validUntil = 2027-03-31 -> het han dung 00:00:00+07:00 ngay 01/04/2027 tren ca Worker lan Cuc bo
  const recGiaHan2027 = {
    ...w2710Truoc.body.thue,
    mfnTemporary: { ...w2710Truoc.body.thue.mfnTemporary, validUntil: '2027-03-31' },
  };
  const tsTruoc0401 = Date.parse('2027-03-31T16:59:59.000Z');
  const tsDung0401 = Date.parse('2027-03-31T17:00:00.000Z');
  const lGhTruoc = chieuThueDao5TheoThoiDiem(recGiaHan2027, { nowMs: tsTruoc0401 });
  const lGhSau = chieuThueDao5TheoThoiDiem(recGiaHan2027, { nowMs: tsDung0401 });
  const wGhTruoc = daoModule.chieuThueDao5TheoThoiDiem(recGiaHan2027, { nowMs: tsTruoc0401 });
  const wGhSau = daoModule.chieuThueDao5TheoThoiDiem(recGiaHan2027, { nowMs: tsDung0401 });
  const lGhBad = chieuThueDao5TheoThoiDiem({ ...recGiaHan2027, mfnTemporary: { rate: '0', validUntil: '2027-02-31' } }, { nowMs: tsDung0401 });
  const wGhBad = daoModule.chieuThueDao5TheoThoiDiem({ ...recGiaHan2027, mfnTemporary: { rate: '0', validUntil: '2027-02-31' } }, { nowMs: tsDung0401 });
  ca('#3460: mfnTemporary validUntil 2027-03-31 con 0 den 23:59:59+07:00 ngay 31/03/2027, sang 00:00:00+07:00 ngay 01/04/2027 -> HET_HAN (ca Cuc bo + Worker, chan ngay khong hop le)',
    lGhTruoc.mfnTemporary?.rate === '0'
    && lGhTruoc.mfnTemporary?.validUntil === '2027-03-31'
    && wGhTruoc.mfnTemporary?.rate === '0'
    && lGhSau.mfnTemporary === undefined
    && lGhSau.mfnTemporaryNote?.status === 'HET_HAN'
    && lGhSau.mfnTemporaryNote?.validUntil === '2027-03-31'
    && lGhSau.mfnTemporaryNote?.lastPeriodTo === '2027-03-31'
    && lGhSau.mfnTemporaryNote?.baseRate === recGiaHan2027.taxNkPreferential
    && wGhSau.mfnTemporary === undefined
    && wGhSau.mfnTemporaryNote?.status === 'HET_HAN'
    && wGhSau.mfnTemporaryNote?.validUntil === '2027-03-31'
    && wGhSau.mfnTemporaryNote?.lastPeriodTo === '2027-03-31'
    && lGhBad.mfnTemporary?.rate === '0'
    && lGhBad.mfnTemporaryNote === undefined
    && wGhBad.mfnTemporary?.rate === '0'
    && wGhBad.mfnTemporaryNote === undefined);

  // 14b. origin TH / CN / KR cho ma ACFTA 0 (-CN) + truyen origin/nowMs qua /tra
  if (row0CnSample) {
    const wCn = await goiCuaThue({ maHs: row0CnSample.hs, origin: 'CN', nowMs: tsTruoc });
    const wTh = await goiCuaThue({ maHs: row0CnSample.hs, origin: 'TH', nowMs: tsTruoc });
    const wKr = await goiCuaThue({ maHs: row0CnSample.hs, origin: 'KR', nowMs: tsTruoc });
    const lTh = await boGoiItem5('dao_5_thue_chinh_sach', 'tk9', { maHs: row0CnSample.hs, origin: 'TH', nowMs: tsTruoc });
    const traThSau = await dieuPhoiCua5Dao({
      ten: 'máy bơm nước ly tâm',
      maHs: row0CnSample.hs,
      origin: 'TH',
      nowMs: tsSau,
      bundleSha: outItem5.manifest.bundleSha,
      goiDao: async (daoId, tk, payload) => {
        if (daoId === 'dao_5_thue_chinh_sach') return boGoiItem5(daoId, tk, payload);
        if (daoId === 'dao_1_buoc0') return { cuaTatTrung: false, ungVien: [{ ma4: '8413', kenh: 'K_THUONG_MAI', diem: 5 }] };
        if (daoId === 'dao_4_goi_bac') return { goiLuat: [] };
        return { ungVien: [] };
      },
    });
    ca(`Item 5: ${row0CnSample.hs} (0 (-CN)) -> CN loai tru, TH huong 0, KR khong phai thanh vien; dieuPhoiCua5Dao truyen origin+nowMs`,
      wCn.body.thue?.acfta?.forOrigin?.eligible === false
      && wTh.body.thue?.acfta?.forOrigin?.eligible === true
      && wTh.body.thue?.acfta?.forOrigin?.rate === 0
      && wKr.body.thue?.acfta?.forOrigin?.eligible === false
      && lTh.thue?.acfta?.forOrigin?.eligible === true
      && traThSau.thue?.acfta?.forOrigin?.eligible === true);
  }

  // 14c. Tra phan nhom 6 so (841370) tren Worker (du all va mock chi co first) va Cuc bo + 392610 -> 39261000
  const wSub6 = await goiCuaThue({ maHs: '841370', origin: 'TH', nowMs: tsSau });
  const lSub6 = await boGoiItem5('dao_5_thue_chinh_sach', 'tk9', { maHs: '841370', origin: 'TH', nowMs: tsSau });
  const wLeaf6 = await goiCuaThue({ maHs: '392610', nowMs: tsTruoc });
  const mockDbOnlyFirst = {
    prepare(sql) {
      let args = [];
      return {
        bind(...a) { args = a; return this; },
        async first() {
          if (sql.includes('hs_code >=')) {
            return { hs_code: '84137091', du_lieu_json: JSON.stringify(outItem5.boNho.dao5Map.get('84137091')) };
          }
          if (sql.includes('hs_code = ?') && args[0] === '84137091') {
            return { hs_code: '84137091', du_lieu_json: JSON.stringify(outItem5.boNho.dao5Map.get('84137091')) };
          }
          return null;
        },
      };
    },
  };
  const rMockFirst = await daoWorker.fetch(new Request('https://dao.internal/thue', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenDaoTest}` },
    body: JSON.stringify({ maHs: '841370', origin: 'TH', nowMs: tsSau }),
  }), { DB: mockDbOnlyFirst, DAO_BEARER_TOKEN: tokenDaoTest });
  const bodyMockFirst = await rMockFirst.json();
  ca('Item 5: tra phan nhom 6 so 841370 tra isSubheading + relatedHsCodes da chieu thoi diem/origin + an toan voi DB chi co .first()',
    wSub6.body.thue?.found === false
    && wSub6.body.thue?.isSubheading === true
    && wSub6.body.thue?.subheading === '841370'
    && wSub6.body.thue?.origin === 'TH'
    && wSub6.body.thue?.totalSubcodes > 5
    && wSub6.body.thue?.relatedHsCodes.every((c) => c.vatRate === '10' && c.acfta?.forOrigin?.origin === 'TH' && c.acfta?.forOrigin?.eligible === false)
    && lSub6.thue?.totalSubcodes === wSub6.body.thue?.totalSubcodes
    && wLeaf6.body.thue?.hsCode === '39261000'
    && rMockFirst.status === 200
    && bodyMockFirst.thue?.isSubheading === true
    && bodyMockFirst.thue?.totalSubcodes === 1);

  // 15. Item 4 (#2962): Bridge __SO_BONG_5_DAO -> ketQuaDoiChung + PII scrub + SO_BONG_DB / URL + phanLoaiVaNapSoBong5Dao
  const sqliteSoBong = new DatabaseSync(':memory:');
  sqliteSoBong.exec(SCHEMA_D1_SO_BONG_SQL);
  const soBongDb = taoD1GiaLap(sqliteSoBong);
  const bongLog4 = [];
  const waitBong4 = [];
  const ctxBong4 = { waitUntil: (p) => waitBong4.push(p) };
  const mockOriginItem4 = async (urlStr) => {
    const u = new URL(urlStr);
    if (u.pathname === '/api/suggest' && u.searchParams.get('case') === 'khop') {
      return new Response(JSON.stringify({ suggestions: [{ hsCode: '84137090' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (u.pathname === '/api/search') {
      return new Response(JSON.stringify({ results: [{ hs: '73181500' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  const envBong4Db = {
    ...envCuaD1,
    CHE_DO_CHUYEN_TAI: 'BONG_5_DAO',
    ORIGIN_120_URL: 'https://origin-120.internal',
    __FETCH_ORIGIN: mockOriginItem4,
    __SO_BONG_5_DAO: { ghi: async (r) => { bongLog4.push(r); } },
    SO_BONG_DB: soBongDb,
  };

  await cuaWorker.fetch(new Request('https://hs-kb.example/api/suggest?case=khop', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'máy bơm nước ly tâm LH 0901234567 khach@example.com TK 105123456789 MST: 0301234567' }),
  }), envBong4Db, ctxBong4);
  await cuaWorker.fetch(new Request(`https://hs-kb.example/api/search?q=${encodeURIComponent('máy bơm nước ly tâm')}`), envBong4Db, ctxBong4);
  await cuaWorker.fetch(new Request('https://hs-kb.example/api/suggest?case=rong', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'máy bơm nước ly tâm' }),
  }), envBong4Db, ctxBong4);

  const urlPostLog = [];
  await cuaWorker.fetch(new Request('https://hs-kb.example/api/search?q=' + encodeURIComponent('máy bơm nước ly tâm')), {
    ...envCuaD1,
    CHE_DO_CHUYEN_TAI: 'BONG_5_DAO',
    ORIGIN_120_URL: 'https://origin-120.internal',
    SO_BONG_THU_NHAN_URL: 'https://thu-nhan.internal/so-bong',
    __FETCH_ORIGIN: mockOriginItem4,
    __FETCH: async (u, init) => {
      urlPostLog.push({ url: u, headers: init.headers, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  }, ctxBong4);
  await Promise.all(waitBong4);

  const dbRowsBong = sqliteSoBong.prepare('SELECT * FROM so_bong_5_dao ORDER BY id ASC').all();
  const rKhop = bongLog4.find((x) => x.maHsOrigin === '84137090');
  const rLech = bongLog4.find((x) => x.maHsOrigin === '73181500');
  const rChua = bongLog4.find((x) => x.maHsOrigin === null);
  const khongLoPii = Boolean(
    rKhop
    && !/0901234567|khach@example\.com|105123456789|0301234567/.test(rKhop.tenHang || '')
    && dbRowsBong.length === 3
    && !/0901234567|khach@example\.com|105123456789|0301234567/.test(dbRowsBong[0].ban_ghi_json || ''),
  );
  ca('Item 4: cua-worker bong ghi dung KHOP_NHOM_4 / SAI_LECH_RO / CHUA_CO_DAP_AN_ORIGIN, che PII, luu SO_BONG_DB & SO_BONG_THU_NHAN_URL',
    rKhop?.ketQuaDoiChung === 'KHOP_NHOM_4'
    && rLech?.ketQuaDoiChung === 'SAI_LECH_RO'
    && rChua?.ketQuaDoiChung === 'CHUA_CO_DAP_AN_ORIGIN'
    && khongLoPii
    && urlPostLog.length === 1
    && urlPostLog[0].headers.authorization === 'Bearer cua-bi-mat-test-cf2'
    && urlPostLog[0].body.ketQuaDoiChung === 'SAI_LECH_RO',
    JSON.stringify({ bongLog4, dbCount: dbRowsBong.length, urlPostLog }));

  // 15b. phanLoaiVaNapSoBong5Dao: CHO_VAO_NGU_DEM (BO_TRO, 0 ghi de M-82) vs SAI_LECH_RO (che PII + hang-cho-bong-5-dao.jsonl)
  const trichAnhEmTest = (id) => (thongTinNutBieu(id)?.phamViTru || []).map((sId) => ({ id: sId, cau: docCauLuatNha(sId) }));
  const vetMongTayTest = {
    vet: [
      {
        bac: '4 số',
        chon: 'bieu:3926',
        trich: [
          { id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' },
          { id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' },
          { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
        ],
      },
      { bac: '6 số', chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }, ...trichAnhEmTest('bieu:392690')] },
      { bac: '7 số', chon: 'bieu:3926909', trich: [...trichAnhEmTest('bieu:3926909')] },
      {
        bac: '8 số',
        chon: 'bieu:39269099',
        trich: [
          { id: 'bieu:39269099', cau: 'Loại khác' },
          { id: 'en:39269099', cau: 'Plastics; other articles n.e.c. in chapter 39' },
          ...trichAnhEmTest('bieu:39269099'),
        ],
      },
    ],
  };
  const kqPhanLoaiBong = await phanLoaiVaNapSoBong5Dao([
    {
      id: 'sb-dat-1',
      tenHang: 'móng tay giả',
      ketQuaDoiChung: 'KHOP_NHOM_4',
      maHsChot: '39269099',
      canCuCau: [{ idCau: 'nhom:3926:ct:16#1', trich: 'Móng tay nhân tạo' }],
      vetKiemTra: vetMongTayTest,
    },
    {
      id: 'sb-lech-1',
      tenTruyVan: 'bơm nước lạ LH 0908887776 user@test.vn 105999888777 MST: 0309998887',
      pathname: '/api/suggest',
      banDuLieu: outItem5.manifest.bundleSha,
      ketQuaDoiChung: 'SAI_LECH_RO',
      maHsOrigin: '73181500',
      ma4Origin: '7318',
      top5: ['8413'],
    },
    {
      id: 'sb-thieu-vet',
      tenHang: 'van điện từ không vết',
      ketQuaDoiChung: 'KHOP_NHOM_4',
      maHsOrigin: '84818099',
    },
  ], { ngay: '2026-12-10', cheDoGhi: 'overwrite' });

  const tepHangChoMongDoi = dataPath('tri-thuc', 'hang-cho-bong-5-dao.jsonl');
  const noiDungHangCho = fs.existsSync(tepHangChoMongDoi) ? fs.readFileSync(tepHangChoMongDoi, 'utf8') : '';
  ca('Item 4: phanLoaiVaNapSoBong5Dao nap ca du chung cu qua CHO_VAO_NGU_DEM (BO_TRO, 0 ghi de M-82) va dua ca lech/thieu vet vao hang-cho-bong-5-dao.jsonl da che PII',
    kqPhanLoaiBong.tomTat.soChoVaoNguDem === 1
    && kqPhanLoaiBong.tomTat.soHangChoBong === 2
    && kqPhanLoaiBong.tomTat.soGhiDeKetLuan === 0
    && kqPhanLoaiBong.choVaoNguDem[0]?.trangThai === 'CHO_VAO_NGU_DEM'
    && kqPhanLoaiBong.choVaoNguDem[0]?.banBoSungDuKien?.tenKhacBoSung?.lop === 'BO_TRO'
    && String(kqPhanLoaiBong.choVaoNguDem[0]?.banBoSungDuKien?.tenKhacBoSung?.nguon || '').startsWith('ngu-dem:')
    && kqPhanLoaiBong.batBien.hopLe === true
    && kqPhanLoaiBong.batBien.soGhiDeKetLuan === 0
    && fs.existsSync(tepHangChoMongDoi)
    && !/0908887776|user@test\.vn|105999888777|0309998887/.test(noiDungHangCho)
    && noiDungHangCho.includes('SAI_LECH_RO')
    && kqPhanLoaiBong.hangChoSoat.length >= 1,
    JSON.stringify(kqPhanLoaiBong.tomTat));

  // 16. #2962 M2/M4 & #2700 H-3: Doc attributes.evidence, attributes & facts[] xuyen suot Cloudflare 5-Dao
  const KY_TU_PHAN_TRAM_TEST = String.fromCharCode(37);

  // 16a. Unit test trichChuoiEvidenceCf, gopVanBanEvidenceCf & taoDanhSachTruyVan5Dao (valueVi rong, key+value+quote, loc sieu du lieu, dich nhanh CJK, khu \u0025)
  const dauVaoEvUnit = {
    evidence: [
      { valueVi: '', text: `nhựa TPU 100${KY_TU_PHAN_TRAM_TEST}` },
      { key: 'material', value: '热塑性聚氨酯', quote: 'cột sản phẩm công nghiệp' },
      { url: 'https://example.com/spec', href: 'https://example.com/a', link: 'https://example.com/b', source: 'web', sourceUrl: 'https://example.com/s', verified: true, confidence: 95, score: 0.99, id: 'ev-1', maLuot: 'luot-1', timestamp: '2026-12-13', createdAt: '2026-12-13', updatedAt: '2026-12-13', origin: 'CN', xuatXu: 'CN', hs: '3926', hsCode: '39269099', maHs: '39269099', text: '聚氨酯 不锈钢 铝合金 硅胶 丁腈橡胶' },
    ],
    attributes: {
      url: 'https://rac.example/khong-lay',
      verified: true,
      confidence: 88,
      hsCode: '99999999',
      powerW: 20,
      chatLieuPhu: 'đàn hồi chịu lực',
      evidence: ['bằng chứng trong attributes'],
    },
    thuocTinh: { evidence: ['bằng chứng trong thuocTinh'] },
    facts: ['Điện áp DC 24V', { key: 'congDung', valueVi: '', text: 'cột đồ gia dụng' }],
  };
  const chupEvUnit = JSON.stringify(dauVaoEvUnit);
  const dsTrichUnit = trichChuoiEvidenceCf(dauVaoEvUnit.evidence);
  const gopUnit = gopVanBanEvidenceCf(dauVaoEvUnit);
  const khongChuaRacMeta = !/https:\/\/|ev-1|luot-1|99999999|39269099|2026-12-13/.test(gopUnit);
  const du6ChatLieuCjk = ['nhựa tpu', 'nhựa pu', 'thép không gỉ', 'hợp kim nhôm', 'silicone', 'cao su nbr']
    .every((vi) => gopUnit.toLowerCase().includes(vi));
  const dsTvCua = cuaModule.taoDanhSachTruyVan5Dao('Dây thun T4024', 'dây thun', 'nhựa tpu cột sản phẩm');
  const dsTvNha = taoDanhSachTruyVan5Dao('Dây thun T4024', 'dây thun', 'nhựa tpu cột sản phẩm');
  ca('#2962 M2/M4 trichChuoiEvidenceCf & gopVanBanEvidenceCf: khong che text khi valueVi rong, giu value+quote, loc 18 khoa rac, dich 6 CJK, khu phan tram, khong dot bien',
    JSON.stringify(dauVaoEvUnit) === chupEvUnit
    && dsTrichUnit.includes('nhựa TPU 100 phần trăm')
    && dsTrichUnit.includes('nhựa tpu')
    && dsTrichUnit.includes('cột sản phẩm công nghiệp')
    && !gopUnit.includes(KY_TU_PHAN_TRAM_TEST)
    && khongChuaRacMeta
    && du6ChatLieuCjk
    && gopUnit.includes('bằng chứng trong attributes')
    && gopUnit.includes('bằng chứng trong thuocTinh')
    && gopUnit.includes('20W')
    && gopUnit.includes('Điện áp DC 24V')
    && gopUnit.includes('cột đồ gia dụng')
    && JSON.stringify(dsTvCua) === JSON.stringify(dsTvNha)
    && dsTvCua.includes('nhựa tpu cột sản phẩm'),
    JSON.stringify({ dsTrichUnit, gopUnit, dsTvCua }));

  // 16b. Hieu nang & bien: 500 phan tu getter + long sau > 5 cap, < 20 ms, dung som dung 40 phan tu, tong <= 2000 ky tu, khu \u0025
  let soLanDocGetterCf = 0;
  const mang500GetterCf = [];
  for (let i = 0; i < 500; i += 1) {
    Object.defineProperty(mang500GetterCf, i, {
      enumerable: true,
      get() {
        soLanDocGetterCf += 1;
        return `mảnh ${i} nhựa TPU 100${KY_TU_PHAN_TRAM_TEST} dùng cột sản phẩm`;
      },
    });
  }
  const mangLongSau6 = [[[[[['sâu cấp 6 phải bỏ']]]]], [['sâu cấp 3 hợp lệ']]];
  const t0Ev = performance.now();
  const kq500 = trichChuoiEvidenceCf(mang500GetterCf);
  const kqSau = trichChuoiEvidenceCf(mangLongSau6);
  const kqGop500 = gopVanBanEvidenceCf({ attributes: { evidence: mang500GetterCf } });
  const dtEvMs = performance.now() - t0Ev;
  ca('#2962 M2/M4 hieu nang & bien: 500 getter + long sau > 5 cap < 20ms, dung som dung 40 phan tu, <= 2000 ky tu, 0 ky tu phan tram',
    dtEvMs < 20
    && kq500.length === 40
    && soLanDocGetterCf <= 82
    && kqGop500.length <= 2000
    && !kqGop500.includes(KY_TU_PHAN_TRAM_TEST)
    && kqSau.includes('sâu cấp 3 hợp lệ')
    && !kqSau.some((s) => s.includes('cấp 6')),
    JSON.stringify({ dtEvMs: Number(dtEvMs.toFixed(2)), len500: kq500.length, soLanDocGetterCf, gopLen: kqGop500.length, kqSau }));

  let soLanDocDon = 0;
  const mang500Don = [];
  for (let i = 0; i < 500; i += 1) {
    Object.defineProperty(mang500Don, i, {
      enumerable: true,
      get() {
        soLanDocDon += 1;
        return `phần tử ${i} nhựa TPU`;
      },
    });
  }
  const kq500Don = trichChuoiEvidenceCf(mang500Don);
  ca('#2962 M2/M4 dung som that su bang || tren mang 500 getter (chi doc <= 41 phan tu)',
    kq500Don.length === 40 && soLanDocDon <= 41,
    `len=${kq500Don.length}, reads=${soLanDocDon}/500`);

  // Dung goi 5-Dao + D1 rieng cho chuong 39, 40, 56, 58, 73, 84, 85 kem muc cua tat hop le co dieuKienBatBuoc (powerW + voltageV)
  const kqDucDc24v = ducMucTuDienChuan({
    id: 'tdc-dc-24v-w46a',
    tenHang: 'động cơ điện một chiều mini',
    tenBanChatVi: 'động cơ điện một chiều công suất không quá 37.5W',
    cumDinhDanh: ['động cơ điện một chiều'],
    laBoPhan: true,
    dieuKienBatBuoc: [
      { khoa: 'powerW', toanTu: 'lte', giaTri: 37.5 },
      { khoa: 'voltageV', toanTu: 'eq', giaTri: 24 },
    ],
    soNhomUngVien: 3,
    maHsChot: '85011049',
    canCuCau: [{ idCau: 'bieu:8501#1', trich: docCauLuatNha('bieu:8501#1') }],
    vetKiemTra: {
      vet: [
        {
          bac: '4 số',
          chon: 'bieu:8501',
          trich: [
            { id: 'bieu:8501', cau: docCauLuatNha('bieu:8501') },
            { id: 'phan:XVI:cg:1:a', cau: docCauLuatNha('phan:XVI:cg:1:a') },
          ],
        },
        { bac: '6 số', chon: 'bieu:850110', trich: [{ id: 'bieu:850110', cau: docCauLuatNha('bieu:850110') }, ...trichAnhEmTest('bieu:850110')] },
        { bac: 'tiêu đề', chon: 'bieu:850110:td1', trich: [{ id: 'bieu:850110:td1', cau: docCauLuatNha('bieu:850110:td1') }] },
        { bac: '7 số', chon: 'bieu:8501104', trich: [{ id: 'bieu:8501104', cau: docCauLuatNha('bieu:8501104') }, ...trichAnhEmTest('bieu:8501104')] },
        { bac: '8 số', chon: 'bieu:85011049', trich: [{ id: 'bieu:85011049', cau: docCauLuatNha('bieu:85011049') }, ...trichAnhEmTest('bieu:85011049')] },
      ],
    },
    daDoiChieuDoiThu: true,
    conTranhChapChuaGiai: false,
    cauHoiConThieu: [],
  });
  const kqDucPipe = ducMucTuDienChuan({
    id: 'tdc-pipe-w46a',
    tenHang: 'khớp nối ống nhựa đặc thù',
    tenBanChatVi: 'khớp nối đường ống bằng nhựa',
    cumDinhDanh: ['khớp nối ống nhựa đặc thù'],
    laBoPhan: true,
    dieuKienBatBuoc: [{ khoa: 'pipeDiameter', toanTu: 'present' }],
    soNhomUngVien: 2,
    maHsChot: '39269099',
    canCuCau: [{ idCau: 'nhom:3926:ct:16#1', trich: 'Móng tay nhân tạo' }],
    vetKiemTra: vetMongTayTest,
    daDoiChieuDoiThu: true,
    conTranhChapChuaGiai: false,
    cauHoiConThieu: [],
  });
  const kqDucProto = ducMucTuDienChuan({
    id: 'tdc-proto-toString',
    tenHang: 'bộ lọc khí nén đặc thù kiểm prototype',
    tenBanChatVi: 'bộ lọc khí nén bằng nhựa',
    cumDinhDanh: ['bộ lọc khí nén đặc thù kiểm prototype'],
    laBoPhan: true,
    dieuKienBatBuoc: [{ khoa: 'toString', toanTu: 'present' }],
    soNhomUngVien: 2,
    maHsChot: '39269099',
    canCuCau: [{ idCau: 'nhom:3926:ct:16#1', trich: 'Móng tay nhân tạo' }],
    vetKiemTra: vetMongTayTest,
    daDoiChieuDoiThu: true,
    conTranhChapChuaGiai: false,
    cauHoiConThieu: [],
  });
  const dsTdcEv = [kqDucDc24v.mucChuan, kqDucPipe.mucChuan, kqDucProto.mucChuan].filter(Boolean);
  const goiEvDir = path.join(tmpDir, 'goi-ev');
  const outEv = dongGoi5DaoCloudflare({
    thuMucGoc: GOC,
    thuMucRa: goiEvDir,
    dsChuong: ['39', '40', '56', '58', '73', '84', '85'],
    ngayThamChieu: '2026-12-09',
    dsTuDienChuan: dsTdcEv,
  });
  const sqlEvDir = path.join(tmpDir, 'sql-ev');
  xuatSqlD1Cho5Dao({ thuMucGoi: goiEvDir, thuMucSqlRa: sqlEvDir });
  const schemaEv = fs.readFileSync(path.join(sqlEvDir, 'schema-d1.sql'), 'utf8');
  const dbEvTheoDao = {};
  for (const daoId of Object.keys(SO_DO_5_DAO_CF)) {
    const sqlite = new DatabaseSync(':memory:');
    napSqlDaoVaoSqlite({ sqliteDb: sqlite, schemaSql: schemaEv, thuMucDao: path.join(sqlEvDir, daoId) });
    dbEvTheoDao[daoId] = taoD1GiaLap(sqlite);
  }
  const demEvWorker = new Map();
  const envCuaEv = {
    BAN_DU_LIEU: outEv.manifest.bundleSha,
    TAM_DUNG_PHEU: '0',
    CUA_BEARER_TOKEN: 'cua-ev-token',
    DAO_BEARER_TOKEN: tokenDaoTest,
    __BO_DEM: {
      get: async (k) => demEvWorker.get(k) || null,
      set: async (k, v) => { demEvWorker.set(k, v); },
    },
  };
  for (const [daoId, def] of Object.entries(SO_DO_5_DAO_CF)) {
    for (const tk of def.taiKhoan) {
      envCuaEv[tk] = {
        fetch: (req) => daoWorker.fetch(req, {
          DB: dbEvTheoDao[daoId],
          DAO_ID: daoId,
          TAI_KHOAN: tk,
          BAN_DU_LIEU: outEv.manifest.bundleSha,
          DAO_BEARER_TOKEN: tokenDaoTest,
        }),
      };
    }
  }
  const boGoiCucBoEv = taoBoThucThi5DaoCucBo({ boNho: outEv.boNho, thuMucGoc: GOC, dsTuDienChuan: dsTdcEv });
  const goiTraEv = async (payload) => {
    const res = await cuaWorker.fetch(new Request('https://cua.example/tra', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer cua-ev-token' },
      body: JSON.stringify(payload),
    }), envCuaEv);
    return { status: res.status, body: await res.json() };
  };
  const goiBuoc0Ev = async (payload) => {
    const res = await daoWorker.fetch(new Request('https://dao.internal/buoc0', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${tokenDaoTest}` },
      body: JSON.stringify(payload),
    }), { DB: dbEvTheoDao.dao_1_buoc0, DAO_BEARER_TOKEN: tokenDaoTest });
    return res.json();
  };

  // 16c. OZ-2026-0560 Truoc/Sau qua /tra, TIEN_LOC_5_DAO, BONG_5_DAO va dieuPhoiCua5Dao
  const evOz0560 = [
    { key: 'material', valueVi: 'Dây thun bằng nhựa TPU (热塑性聚氨酯)', quote: '12000 sợi/kg, dùng để cột sản phẩm' },
  ];
  const oz0560B0KhongEv = await goiBuoc0Ev({ ten: 'Dây thun T4024' });
  const oz0560TraTruoc = await goiTraEv({ ten: 'Dây thun T4024', k: 5, khongDem: true });
  const oz0560B0CoEv = await goiBuoc0Ev({ ten: 'Dây thun T4024', attributes: { evidence: evOz0560 } });
  const oz0560TraSau = await goiTraEv({ ten: 'Dây thun T4024', attributes: { evidence: evOz0560 }, k: 5, khongDem: true });
  const oz0560LocalSau = await dieuPhoiCua5Dao({
    ten: 'Dây thun T4024',
    attributes: { evidence: evOz0560 },
    k: 5,
    bundleSha: outEv.manifest.bundleSha,
    goiDao: boGoiCucBoEv,
  });

  const originLogEv = [];
  const mockOriginEv = async (urlStr, init = {}) => {
    const u = new URL(urlStr);
    const hdrObj = {};
    if (init.headers && typeof init.headers.forEach === 'function') {
      init.headers.forEach((v, k) => { hdrObj[k.toLowerCase()] = v; });
    }
    originLogEv.push({ path: u.pathname, headers: hdrObj });
    return new Response(JSON.stringify({ ok: true, suggestions: [{ hsCode: '39269099' }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  await cuaWorker.fetch(new Request('https://hs-kb.example/api/suggest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'Dây thun T4024', attributes: { evidence: evOz0560 } }),
  }), {
    ...envCuaEv,
    CHE_DO_CHUYEN_TAI: 'BAT_CONG_KHAI',
    ORIGIN_120_URL: 'https://origin-120.internal',
    __FETCH_ORIGIN: mockOriginEv,
  });
  const hdrTienLoc560 = originLogEv[0]?.headers?.['x-oz-cf-ung-vien-4so'] || '';

  const bong560Log = [];
  const waitBong560 = [];
  await cuaWorker.fetch(new Request('https://hs-kb.example/api/suggest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ description: 'Dây thun T4024', attributes: { evidence: evOz0560 } }),
  }), {
    ...envCuaEv,
    CHE_DO_CHUYEN_TAI: 'BONG_5_DAO',
    ORIGIN_120_URL: 'https://origin-120.internal',
    __FETCH_ORIGIN: mockOriginEv,
    __SO_BONG_5_DAO: { ghi: async (r) => { bong560Log.push(r); } },
  }, { waitUntil: (p) => waitBong560.push(p) });
  await Promise.all(waitBong560);

  const top5Truoc560 = (oz0560TraTruoc.body.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  const top5SauD1560 = (oz0560TraSau.body.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  const top5SauLocal560 = (oz0560LocalSau.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  ca('#2962 M2/M4 OZ-2026-0560: khong evidence giu 0 cauTruyVanPhu; co attributes.evidence (TPU + CJK + cot san pham) dua 3926 vao top 5 qua /tra, TIEN_LOC, BONG_5_DAO & dieuPhoiCua5Dao',
    !Object.prototype.hasOwnProperty.call(oz0560B0KhongEv, 'cauTruyVanPhu')
    && typeof oz0560B0CoEv.cauTruyVanPhu === 'string' && oz0560B0CoEv.cauTruyVanPhu.length <= 60
    && top5Truoc560[0] !== '3926'
    && top5SauD1560.includes('3926')
    && top5SauLocal560.includes('3926')
    && hdrTienLoc560.split(',').slice(0, 5).includes('3926')
    && bong560Log.length === 1 && bong560Log[0].top5.includes('3926') && bong560Log[0].ketQuaDoiChung === 'KHOP_NHOM_4',
    JSON.stringify({ top5Truoc560, top5SauD1560, top5SauLocal560, hdrTienLoc560, bong560: bong560Log[0], cauTruyVanPhu: oz0560B0CoEv.cauTruyVanPhu }));

  // 16d. Cua tat dieuKienBatBuoc (powerW + voltageV) nhan thong so tu attributes.evidence & facts[] mang -> TRUNG_CUA_TAT (ca D1 lan cuc bo)
  const ctTruocNoEv = await goiTraEv({ ten: 'động cơ điện một chiều', khongDem: true });
  const ctSauEvD1 = await goiTraEv({ ten: 'động cơ điện một chiều', attributes: { evidence: ['Thông số: 24V 20W'] }, khongDem: true });
  const ctSauFactsD1 = await goiTraEv({ ten: 'động cơ điện một chiều', facts: ['Điện áp DC 24V', 'Công suất 20W'], khongDem: true });
  const ctVuotNguongD1 = await goiTraEv({ ten: 'động cơ điện một chiều', attributes: { evidence: ['Thông số: 24V 500W'] }, khongDem: true });
  const ctKhongGhepMoTaNorm = await goiTraEv({ ten: 'máy bơm nước', attributes: { evidence: ['động cơ điện một chiều 24V 20W'] }, khongDem: true });
  const ctSauEvLocal = await dieuPhoiCua5Dao({
    ten: 'động cơ điện một chiều',
    attributes: { evidence: ['Thông số: 24V 20W'] },
    bundleSha: outEv.manifest.bundleSha,
    goiDao: boGoiCucBoEv,
  });
  const ctSauFactsLocal = await dieuPhoiCua5Dao({
    ten: 'động cơ điện một chiều',
    facts: ['Điện áp DC 24V', 'Công suất 20W'],
    bundleSha: outEv.manifest.bundleSha,
    goiDao: boGoiCucBoEv,
  });
  ca('#2962 M2/M4 cua_tat dieuKienBatBuoc (powerW/voltageV) tu attributes.evidence & facts[] -> TRUNG_CUA_TAT (D1 + cuc bo); vuot 500W & moTaNorm tach biet khong trung gia',
    kqDucDc24v.trangThai === 'DA_DUC_CHUAN'
    && ctTruocNoEv.body.trangThai !== 'TRUNG_CUA_TAT'
    && ctSauEvD1.body.trangThai === 'TRUNG_CUA_TAT' && ctSauEvD1.body.maHs === '85011049'
    && ctSauFactsD1.body.trangThai === 'TRUNG_CUA_TAT' && ctSauFactsD1.body.maHs === '85011049'
    && ctVuotNguongD1.body.trangThai !== 'TRUNG_CUA_TAT'
    && ctKhongGhepMoTaNorm.body.trangThai !== 'TRUNG_CUA_TAT'
    && ctSauEvLocal.trangThai === 'TRUNG_CUA_TAT' && ctSauEvLocal.maHs === '85011049'
    && ctSauFactsLocal.trangThai === 'TRUNG_CUA_TAT' && ctSauFactsLocal.maHs === '85011049',
    JSON.stringify({
      duc: kqDucDc24v.trangThai,
      truoc: ctTruocNoEv.body.trangThai,
      evD1: ctSauEvD1.body.trangThai,
      factsD1: ctSauFactsD1.body.trangThai,
      vuot: ctVuotNguongD1.body.trangThai,
      tachMoTa: ctKhongGhepMoTaNorm.body.trangThai,
      evLocal: ctSauEvLocal.trangThai,
      factsLocal: ctSauFactsLocal.trangThai,
    }));

  // 16e. Cuu ten rong nghia "Hang mau OZ-2026-0560" + evidence "Op lung dien thoai bang nhua TPU" -> <= 60 ky tu & tim ra 3926; ca nguoc rac/url/model -> null
  const rongKhongEvB0 = await goiBuoc0Ev({ ten: 'Hàng mẫu OZ-2026-0560' });
  const rongCuuB0 = await goiBuoc0Ev({ ten: 'Hàng mẫu OZ-2026-0560', evidence: 'Ốp lưng điện thoại bằng nhựa TPU' });
  const rongCuuTra = await goiTraEv({ ten: 'Hàng mẫu OZ-2026-0560', evidence: 'Ốp lưng điện thoại bằng nhựa TPU', k: 5, khongDem: true });
  const rongCuuLocal = await dieuPhoiCua5Dao({
    ten: 'Hàng mẫu OZ-2026-0560',
    evidence: 'Ốp lưng điện thoại bằng nhựa TPU',
    k: 5,
    bundleSha: outEv.manifest.bundleSha,
    goiDao: boGoiCucBoEv,
  });
  const rongRacB0 = await goiBuoc0Ev({
    ten: 'Hàng mẫu OZ-2026-0560',
    evidence: ['https://example.com/spec', 'Đơn OZ-2026-0560', 'model: AB1234', 'AB1234', { url: 'https://a.b', type: 'web' }],
  });
  const rongRacLocal = await boGoiCucBoEv('dao_1_buoc0', 'tk1', {
    ten: 'Hàng mẫu OZ-2026-0560',
    evidence: ['https://example.com/spec', 'Đơn OZ-2026-0560', 'model: AB1234', 'AB1234'],
  });
  const top5RongCuuD1 = (rongCuuTra.body.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  const top5RongCuuLocal = (rongCuuLocal.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  ca('#2962 M2/M4 cuu ten rong nghia tu evidence -> cauTruyVanCuaA <= 60 ky tu & ra 3926 top 5; ca nguoc evidence rac/url/model -> cauTruyVanCuaA === null',
    rongKhongEvB0.cauTruyVanCuaA === null
    && typeof rongCuuB0.cauTruyVanCuaA === 'string' && rongCuuB0.cauTruyVanCuaA.length >= 3 && rongCuuB0.cauTruyVanCuaA.length <= 60
    && top5RongCuuD1.includes('3926')
    && top5RongCuuLocal.includes('3926')
    && rongRacB0.cauTruyVanCuaA === null
    && !Object.prototype.hasOwnProperty.call(rongRacB0, 'cauTruyVanPhu')
    && rongRacLocal.cauTruyVanCuaA === null,
    JSON.stringify({ rongKhongEvB0, rongCuuB0, top5RongCuuD1, top5RongCuuLocal, rongRacB0, rongRacLocalCuaA: rongRacLocal.cauTruyVanCuaA }));

  // 16f. Phan chung may chu: "Gioang lam kin cao su" + evidence "dung cho may bom nuoc ly tam model AR2000" khong bi cuop sang 8413
  const gioangB0 = await goiBuoc0Ev({
    ten: 'Gioăng làm kín cao su',
    attributes: { evidence: 'dùng cho máy bơm nước ly tâm model AR2000' },
  });
  const gioangD1 = await goiTraEv({
    ten: 'Gioăng làm kín cao su',
    attributes: { evidence: 'dùng cho máy bơm nước ly tâm model AR2000' },
    k: 5,
    khongDem: true,
  });
  const gioangLocal = await dieuPhoiCua5Dao({
    ten: 'Gioăng làm kín cao su',
    attributes: { evidence: 'dùng cho máy bơm nước ly tâm model AR2000' },
    k: 5,
    bundleSha: outEv.manifest.bundleSha,
    goiDao: boGoiCucBoEv,
  });
  const top5GioangD1 = (gioangD1.body.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  const top5GioangLocal = (gioangLocal.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  ca('#2962 M2/M4 phan chung may chu: menh de dung cho may bom khong cuop gioang cao su sang 8413 (D1 + cuc bo)',
    !Object.prototype.hasOwnProperty.call(gioangB0, 'cauTruyVanPhu')
    && top5GioangD1[0] === '4016' && !top5GioangD1.includes('8413')
    && top5GioangLocal[0] === '4016' && !top5GioangLocal.includes('8413'),
    JSON.stringify({ gioangB0, top5GioangD1, top5GioangLocal }));

  // 16g. Tach khoa dem khoaDem cho 2 yeu cau cung ten nhung khac attributes.evidence (cua-worker + dieuPhoiCua5Dao)
  demEvWorker.clear();
  const c1 = await goiTraEv({ ten: 'Dây thun T4024', attributes: { evidence: ['nhựa TPU'] }, k: 5 });
  const c2 = await goiTraEv({ ten: 'Dây thun T4024', attributes: { evidence: ['nhựa TPU'] }, k: 5 });
  const c3 = await goiTraEv({ ten: 'Dây thun T4024', attributes: { evidence: ['cao su lưu hóa tự nhiên'] }, k: 5 });
  const c4 = await goiTraEv({ ten: 'Dây thun T4024', k: 5 });

  const boDemLocalEv = new Map();
  const l1 = await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', attributes: { evidence: ['nhựa TPU'] }, k: 5, bundleSha: outEv.manifest.bundleSha, boDem: boDemLocalEv, goiDao: boGoiCucBoEv });
  const l2 = await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', attributes: { evidence: ['nhựa TPU'] }, k: 5, bundleSha: outEv.manifest.bundleSha, boDem: boDemLocalEv, goiDao: boGoiCucBoEv });
  const l3 = await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', attributes: { evidence: ['cao su lưu hóa tự nhiên'] }, k: 5, bundleSha: outEv.manifest.bundleSha, boDem: boDemLocalEv, goiDao: boGoiCucBoEv });
  const l4 = await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', k: 5, bundleSha: outEv.manifest.bundleSha, boDem: boDemLocalEv, goiDao: boGoiCucBoEv });
  ca('#2962 M2/M4 tach khoaDem cho 2 yeu cau cung ten nhung khac attributes.evidence (cua-worker + dieuPhoiCua5Dao), giu nguyen khoaDem khi khong evidence',
    c1.body.tuDem === false
    && c2.body.tuDem === true
    && c3.body.tuDem === false
    && c4.body.tuDem === false
    && demEvWorker.size === 3
    && l1.tuDem === false
    && l2.tuDem === true
    && l3.tuDem === false
    && l4.tuDem === false
    && l1.khoaDem !== l3.khoaDem
    && l4.khoaDem.endsWith(':5:'),
    JSON.stringify({ workerSize: demEvWorker.size, tuDemW: [c1.body.tuDem, c2.body.tuDem, c3.body.tuDem, c4.body.tuDem], tuDemL: [l1.tuDem, l2.tuDem, l3.tuDem, l4.tuDem], khoaNoEv: l4.khoaDem }));

  // 16h. BLOCKING-1 (audit V1): pipeDiameter 2 chieu — chan ngay thang 15/06/2026, 2026/06/15, 06/2026, 1/2/2026; nhan dung G1/2, DN25, ren 1/2 inch, phi 3/4
  const pipeNgaySai = ['Ngày nhập 15/06/2026', 'Chứng từ 2026/06/15', 'Lô hàng 06/2026', 'Đợt 1/2/2026'];
  const pipeHopLe = ['Đầu nối ren G1/2 bằng nhựa', 'Đường kính ống DN25', 'đầu nối ren 1/2 inch', 'ống phi 3/4'];
  const kqPipeSaiD1 = [];
  const kqPipeSaiLocal = [];
  for (const ev of pipeNgaySai) {
    kqPipeSaiD1.push((await goiTraEv({ ten: 'khớp nối ống nhựa đặc thù', attributes: { evidence: [ev] }, khongDem: true })).body.trangThai);
    kqPipeSaiLocal.push((await dieuPhoiCua5Dao({ ten: 'khớp nối ống nhựa đặc thù', attributes: { evidence: [ev] }, bundleSha: outEv.manifest.bundleSha, goiDao: boGoiCucBoEv })).trangThai);
  }
  const kqPipeDungD1 = [];
  const kqPipeDungLocal = [];
  for (const ev of pipeHopLe) {
    kqPipeDungD1.push((await goiTraEv({ ten: 'khớp nối ống nhựa đặc thù', attributes: { evidence: [ev] }, khongDem: true })).body.trangThai);
    kqPipeDungLocal.push((await dieuPhoiCua5Dao({ ten: 'khớp nối ống nhựa đặc thù', attributes: { evidence: [ev] }, bundleSha: outEv.manifest.bundleSha, goiDao: boGoiCucBoEv })).trangThai);
  }
  ca('#2962 audit BLOCKING-1 pipeDiameter 2 chieu: ngay 15/06/2026, 2026/06/15, 06/2026, 1/2/2026 khong trung gia; G1/2, DN25, ren 1/2 inch, phi 3/4 trung dung (D1 + cuc bo)',
    kqDucPipe.trangThai === 'DA_DUC_CHUAN'
    && kqPipeSaiD1.every((st) => st !== 'TRUNG_CUA_TAT')
    && kqPipeSaiLocal.every((st) => st !== 'TRUNG_CUA_TAT')
    && kqPipeDungD1.every((st) => st === 'TRUNG_CUA_TAT')
    && kqPipeDungLocal.every((st) => st === 'TRUNG_CUA_TAT'),
    JSON.stringify({ kqPipeSaiD1, kqPipeSaiLocal, kqPipeDungD1, kqPipeDungLocal }));

  // 16i. BLOCKING-2 (audit V1): chan menh de may chu ro vao thuocTinhCuaTat, so thap phan 1.5kW & tinh tu tieng Anh
  const b2CtD1 = await goiTraEv({ ten: 'động cơ điện một chiều', attributes: { evidence: 'dùng cho máy bơm 24V 20W' }, khongDem: true });
  const b2CtLocal = await dieuPhoiCua5Dao({ ten: 'động cơ điện một chiều', attributes: { evidence: 'dùng cho máy bơm 24V 20W' }, bundleSha: outEv.manifest.bundleSha, goiDao: boGoiCucBoEv });
  const b2KwB0 = await goiBuoc0Ev({ ten: 'Gioăng làm kín cao su', attributes: { evidence: 'dùng cho máy bơm ly tâm 1.5kW model AR2000' } });
  const b2KwD1 = await goiTraEv({ ten: 'Gioăng làm kín cao su', attributes: { evidence: 'dùng cho máy bơm ly tâm 1.5kW model AR2000' }, k: 5, khongDem: true });
  const b2KwLocal = await dieuPhoiCua5Dao({ ten: 'Gioăng làm kín cao su', attributes: { evidence: 'dùng cho máy bơm ly tâm 1.5kW model AR2000' }, k: 5, bundleSha: outEv.manifest.bundleSha, goiDao: boGoiCucBoEv });
  const b2EnB0 = await goiBuoc0Ev({ ten: 'Gioăng làm kín cao su', attributes: { evidence: 'for centrifugal water pump AR2000' } });
  const b2EnD1 = await goiTraEv({ ten: 'Gioăng làm kín cao su', attributes: { evidence: 'for centrifugal water pump AR2000' }, k: 5, khongDem: true });
  const b2EnLocal = await dieuPhoiCua5Dao({ ten: 'Gioăng làm kín cao su', attributes: { evidence: 'for centrifugal water pump AR2000' }, k: 5, bundleSha: outEv.manifest.bundleSha, goiDao: boGoiCucBoEv });
  const top5B2KwD1 = (b2KwD1.body.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  const top5B2KwLocal = (b2KwLocal.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  const top5B2EnD1 = (b2EnD1.body.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  const top5B2EnLocal = (b2EnLocal.ungVien4So || []).slice(0, 5).map((x) => x.ma4);
  ca('#2962 audit BLOCKING-2: menh de may chu khong ro thuocTinhCuaTat (24V 20W), khong lot 1.5kW AR2000, khong lot for centrifugal water pump AR2000 (D1 + cuc bo)',
    b2CtD1.body.trangThai !== 'TRUNG_CUA_TAT'
    && b2CtLocal.trangThai !== 'TRUNG_CUA_TAT'
    && !Object.prototype.hasOwnProperty.call(b2KwB0, 'cauTruyVanPhu')
    && !b2KwB0.ungVien.some((u) => ['8413', '8481', '8501'].includes(u.ma4))
    && !top5B2KwD1.some((m) => ['8413', '8481', '8501'].includes(m))
    && !top5B2KwLocal.some((m) => ['8413', '8481', '8501'].includes(m))
    && !Object.prototype.hasOwnProperty.call(b2EnB0, 'cauTruyVanPhu')
    && !b2EnB0.ungVien.some((u) => ['8413', '8481', '8501'].includes(u.ma4))
    && !top5B2EnD1.some((m) => ['8413', '8481', '8501'].includes(m))
    && !top5B2EnLocal.some((m) => ['8413', '8481', '8501'].includes(m)),
    JSON.stringify({ b2CtD1: b2CtD1.body.trangThai, b2CtLocal: b2CtLocal.trangThai, b2KwB0, top5B2KwD1, top5B2KwLocal, b2EnB0, top5B2EnD1, top5B2EnLocal }));

  // 16j. BLOCKING-3 (audit V1): chong crash circular object (trich/gop/dieuPhoi/cua-worker) & dung som bien 1998-1999 ky tu + chan doc 500 getter trong khoaDem
  const cycEv = { text: 'Dây thun bằng nhựa TPU (热塑性聚氨酯)', quote: 'cột sản phẩm' };
  cycEv.self = cycEv;
  const cycTrichW = trichChuoiEvidenceCf(cycEv);
  const cycTrichL = trichChuoiEvidenceCfLocal(cycEv);
  const cycGopW = gopVanBanEvidenceCf({ attributes: { evidence: cycEv } });
  const cycGopL = gopVanBanEvidenceCfLocal({ attributes: { evidence: cycEv } });
  const cycLocal = await dieuPhoiCua5Dao({
    ten: 'Dây thun T4024',
    attributes: { evidence: cycEv },
    k: 5,
    bundleSha: outEv.manifest.bundleSha,
    boDem: new Map(),
    goiDao: boGoiCucBoEv,
  });
  const mockCircularReq = {
    url: 'https://cua.example/tra',
    method: 'POST',
    headers: new Headers({ 'content-type': 'application/json', authorization: 'Bearer cua-ev-token' }),
    json: async () => ({ ten: 'Dây thun T4024', attributes: { evidence: cycEv }, k: 5 }),
  };
  const cycCuaRes = await cuaWorker.fetch(mockCircularReq, envCuaEv);
  const cycCuaBody = await cycCuaRes.json();

  const kqBien1998 = [];
  for (const lenDau of [1998, 1999]) {
    let readsW = 0;
    let readsL = 0;
    const taoMangBien = (onRead) => {
      const a = [];
      for (let i = 0; i < 500; i += 1) {
        Object.defineProperty(a, i, {
          enumerable: true,
          get() {
            onRead();
            return i === 0 ? 'x'.repeat(lenDau) : `nhựa tpu phần tử ${i}`;
          },
        });
      }
      return a;
    };
    const outW = trichChuoiEvidenceCf(taoMangBien(() => { readsW += 1; }));
    const outL = trichChuoiEvidenceCfLocal(taoMangBien(() => { readsL += 1; }));
    kqBien1998.push({ lenDau, lenW: outW.length, readsW, lenL: outL.length, readsL });
  }

  let readsKhoaDemLocal = 0;
  const mang500KhoaDem = [];
  for (let i = 0; i < 500; i += 1) {
    Object.defineProperty(mang500KhoaDem, i, {
      enumerable: true,
      get() {
        readsKhoaDemLocal += 1;
        return `mảnh ${i} nhựa TPU`;
      },
    });
  }
  await dieuPhoiCua5Dao({
    ten: 'Dây thun T4024',
    attributes: { evidence: mang500KhoaDem },
    k: 5,
    bundleSha: outEv.manifest.bundleSha,
    boDem: new Map(),
    goiDao: async (daoId) => (daoId === 'dao_4_goi_bac' ? { goiLuat: [] } : { cuaTatTrung: false, ungVien: [{ ma4: '3926', kenh: 'K_THUONG_MAI', diem: 5 }] }),
  });

  ca('#2962 audit BLOCKING-3: circular object khong crash tren trich/gop/dieuPhoi/cua-worker; bien 1998-1999 ky tu dung som <= 2/500 getter; khoaDem doc <= 40/500 getter',
    cycGopW === cycGopL
    && cycTrichW.includes('Dây thun bằng nhựa TPU (nhựa tpu)')
    && cycTrichL.includes('Dây thun bằng nhựa TPU (nhựa tpu)')
    && cycLocal.ok === true && (cycLocal.ungVien4So || []).slice(0, 5).some((x) => x.ma4 === '3926')
    && cycCuaRes.status === 200 && (cycCuaBody.ungVien4So || []).slice(0, 5).some((x) => x.ma4 === '3926')
    && kqBien1998.every((x) => x.lenW === 1 && x.readsW <= 2 && x.lenL === 1 && x.readsL <= 2)
    && readsKhoaDemLocal <= 41,
    JSON.stringify({ cycGopSame: cycGopW === cycGopL, cycCuaStatus: cycCuaRes.status, kqBien1998, readsKhoaDemLocal }));

  // 16k. MEDIUM-1 (audit V1): doi chung parity tuyet doi dao-worker vs nam-dao-cf tren 26 khoa rac metaEv & facts: [{ powerW: 20 }]
  const mauParityMeta = {
    evidence: [
      {
        url: 'https://a.example/1',
        href: 'https://a.example/2',
        link: 'https://a.example/3',
        source: 'erp',
        sourceUrl: 'https://a.example/4',
        source_url: 'https://a.example/5',
        verified: true,
        confidence: 99,
        score: 0.99,
        id: 'id-999',
        maLuot: 'LUOT-888',
        ma_luot: 'LUOT-777',
        timestamp: '2026-12-13T00:00:00Z',
        createdAt: '2026-12-13',
        created_at: '2026-12-12',
        updatedAt: '2026-12-14',
        updated_at: '2026-12-14',
        origin: 'CN-SECRET',
        xuatXu: 'VN-SECRET',
        xuat_xu: 'JP-SECRET',
        hs: '9999',
        hsCode: '99998888',
        hs_code: '99997777',
        maHs: '99996666',
        ma_hs: '99995555',
        nguon: 'noi-bo-secret',
        text: 'Dây thun bằng nhựa TPU (热塑性聚氨酯)',
      },
    ],
    attributes: {
      maLuot: 'ATTR-LUOT',
      origin: 'ATTR-CN',
      hsCode: '88887777',
      href: 'https://attr.example',
      link: 'https://link.example',
      material: 'nhựa kỹ thuật',
    },
    facts: [{ powerW: 20 }, { key: 'voltageV', value: 24 }],
  };
  const gopParityW = gopVanBanEvidenceCf(mauParityMeta);
  const gopParityL = gopVanBanEvidenceCfLocal(mauParityMeta);
  const trichParityW = trichChuoiEvidenceCf(mauParityMeta.evidence);
  const trichParityL = trichChuoiEvidenceCfLocal(mauParityMeta.evidence);
  const ctFactsObjD1 = await goiTraEv({ ten: 'động cơ điện một chiều', facts: [{ powerW: 20 }, { voltageV: 24 }], khongDem: true });
  const ctFactsObjLocal = await dieuPhoiCua5Dao({
    ten: 'động cơ điện một chiều',
    facts: [{ powerW: 20 }, { voltageV: 24 }],
    bundleSha: outEv.manifest.bundleSha,
    goiDao: boGoiCucBoEv,
  });
  ca('#2962 audit MEDIUM-1 parity dao-worker === nam-dao-cf: loc sach 26 khoa rac (maLuot/origin/hsCode/href/link) va giu facts: [{ powerW: 20 }] -> TRUNG_CUA_TAT',
    gopParityW === gopParityL
    && JSON.stringify(trichParityW) === JSON.stringify(trichParityL)
    && !/LUOT-888|LUOT-777|ATTR-LUOT|CN-SECRET|VN-SECRET|JP-SECRET|ATTR-CN|99998888|99997777|99996666|99995555|88887777|attr\.example|link\.example|noi-bo-secret/.test(gopParityL)
    && gopParityL.includes('20W')
    && gopParityL.includes('24V')
    && ctFactsObjD1.body.trangThai === 'TRUNG_CUA_TAT' && ctFactsObjD1.body.maHs === '85011049'
    && ctFactsObjLocal.trangThai === 'TRUNG_CUA_TAT' && ctFactsObjLocal.maHs === '85011049',
    JSON.stringify({ gopParityW, gopParityL, ctFactsObjD1: ctFactsObjD1.body.trangThai, ctFactsObjLocal: ctFactsObjLocal.trangThai }));

  // 16l. MEDIUM-2 (audit V1): chong ReDoS O(N^2) -> O(N) tren 'a-'.repeat(40000) < 50 ms (ham) & < 200 ms (/buoc0)
  const chuoiRedos = 'a-'.repeat(40000);
  const tRedosFnW0 = performance.now();
  laChuoiRongNghia(chuoiRedos);
  const dtRedosFnW = performance.now() - tRedosFnW0;
  const tRedosFnL0 = performance.now();
  laChuoiRongNghiaCfLocal(chuoiRedos);
  const dtRedosFnL = performance.now() - tRedosFnL0;
  await goiBuoc0Ev({ ten: 'a-'.repeat(1000) });
  const tRedosB0 = performance.now();
  await goiBuoc0Ev({ ten: chuoiRedos });
  const dtRedosB0 = performance.now() - tRedosB0;
  ca('#2962 audit MEDIUM-2 chong ReDoS: a-.repeat(40000) chay O(N) < 50 ms tren laChuoiRongNghia (dao-worker + nam-dao-cf) & < 200 ms tren /buoc0',
    dtRedosFnW < 50 && dtRedosFnL < 50 && dtRedosB0 < 200,
    JSON.stringify({ dtRedosFnW: Number(dtRedosFnW.toFixed(2)), dtRedosFnL: Number(dtRedosFnL.toFixed(2)), dtRedosB0: Number(dtRedosB0.toFixed(2)) }));

  // 16m. LOW-1 (audit V1): khong nhan doi attributes.evidence sang truong evidence rieng tren cua-worker & dieuPhoiCua5Dao
  let payloadD1CuaAttrOnly = null;
  let payloadD1CuaExplicitEv = null;
  const envSpyLow1 = {
    BAN_DU_LIEU: outEv.manifest.bundleSha,
    CUA_BEARER_TOKEN: 'cua-ev-token',
    __GOI_BAN_SAO: async (daoId, _tk, _path, payload) => {
      if (daoId === 'dao_1_buoc0') {
        if (!payloadD1CuaAttrOnly) payloadD1CuaAttrOnly = payload;
        else payloadD1CuaExplicitEv = payload;
        return { ok: true, cuaTatTrung: false, cauTruyVanCuaA: 'dây thun', ungVien: [{ ma4: '3926', kenh: 'K_THUONG_MAI', diem: 5 }] };
      }
      if (daoId === 'dao_4_goi_bac') return { ok: true, goiLuat: [] };
      return { ok: true, ungVien: [] };
    },
  };
  await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer cua-ev-token' },
    body: JSON.stringify({ ten: 'Dây thun T4024', attributes: { evidence: ['nhựa TPU'] } }),
  }), envSpyLow1);
  await cuaWorker.fetch(new Request('https://cua.example/tra', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer cua-ev-token' },
    body: JSON.stringify({ ten: 'Dây thun T4024', evidence: ['nhựa TPU'] }),
  }), envSpyLow1);

  let payloadD1LocalAttrOnly = null;
  let payloadD1LocalExplicitEv = null;
  const spyGoiDaoLow1 = async (daoId, _tk, payload) => {
    if (daoId === 'dao_1_buoc0') {
      if (!payloadD1LocalAttrOnly) payloadD1LocalAttrOnly = payload;
      else payloadD1LocalExplicitEv = payload;
      return { cuaTatTrung: false, cauTruyVanCuaA: 'dây thun', ungVien: [{ ma4: '3926', kenh: 'K_THUONG_MAI', diem: 5 }] };
    }
    if (daoId === 'dao_4_goi_bac') return { goiLuat: [] };
    return { ungVien: [] };
  };
  await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', attributes: { evidence: ['nhựa TPU'] }, bundleSha: outEv.manifest.bundleSha, goiDao: spyGoiDaoLow1 });
  await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', evidence: ['nhựa TPU'], bundleSha: outEv.manifest.bundleSha, goiDao: spyGoiDaoLow1 });
  ca('#2962 audit LOW-1: khong nhan doi attributes.evidence sang truong evidence rieng; chi truyen evidence khi caller truyen tuong minh',
    Boolean(payloadD1CuaAttrOnly?.attributes?.evidence)
    && !Object.prototype.hasOwnProperty.call(payloadD1CuaAttrOnly, 'evidence')
    && Array.isArray(payloadD1CuaExplicitEv?.evidence)
    && !Object.prototype.hasOwnProperty.call(payloadD1CuaExplicitEv, 'attributes')
    && Boolean(payloadD1LocalAttrOnly?.attributes?.evidence)
    && !Object.prototype.hasOwnProperty.call(payloadD1LocalAttrOnly, 'evidence')
    && Array.isArray(payloadD1LocalExplicitEv?.evidence)
    && !Object.prototype.hasOwnProperty.call(payloadD1LocalExplicitEv, 'attributes'),
    JSON.stringify({ payloadD1CuaAttrOnly, payloadD1CuaExplicitEv, payloadD1LocalAttrOnly, payloadD1LocalExplicitEv }));

  // 16n. Hoi quy #3033/#3036: boc nhan OCR, URL noi dong, thong so tran, Object.prototype va khoaDem do sau 2
  const n1W = await goiBuoc0Ev({ ten: 'Hàng mẫu', attributes: { evidence: 'Thông số: 220V 50Hz; Tên gốc: Bơm nước' } });
  const n1L = await boGoiCucBoEv('dao_1_buoc0', '', { ten: 'Hàng mẫu', attributes: { evidence: 'Thông số: 220V 50Hz; Tên gốc: Bơm nước' } });
  const n2W = await goiBuoc0Ev({ ten: 'Hàng mẫu', attributes: { evidence: 'Tên gốc: Khay nhựa đựng linh kiện, kích thước 300x200mm' } });
  const n2L = await boGoiCucBoEv('dao_1_buoc0', '', { ten: 'Hàng mẫu', attributes: { evidence: 'Tên gốc: Khay nhựa đựng linh kiện, kích thước 300x200mm' } });
  const n4W = await goiBuoc0Ev({ ten: 'Hàng mẫu', attributes: { evidence: 'Tên gốc: Van bi đồng\nURL: https://example.org/x\nThông số: DN15\nQuy cách: 12000 sợi/kg' } });
  const n4L = await boGoiCucBoEv('dao_1_buoc0', '', { ten: 'Hàng mẫu', attributes: { evidence: 'Tên gốc: Van bi đồng\nURL: https://example.org/x\nThông số: DN15\nQuy cách: 12000 sợi/kg' } });
  const nTranW = await goiBuoc0Ev({ ten: 'Hàng mẫu', attributes: { evidence: '24V 20W; DN15; 10kV; 100psi; 12000 sợi/kg' } });
  const nTranL = await boGoiCucBoEv('dao_1_buoc0', '', { ten: 'Hàng mẫu', attributes: { evidence: '24V 20W; DN15; 10kV; 100psi; 12000 sợi/kg' } });
  const nPipeTyLe = await goiTraEv({ ten: 'khớp nối ống nhựa đặc thù', attributes: { evidence: ['Lô hàng tỷ lệ 01/12'] }, khongDem: true });
  const kDepthA = await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', attributes: { evidence: [{ nested: { text: 'nhựa TPU đỏ' } }] }, k: 5, bundleSha: outEv.manifest.bundleSha, goiDao: boGoiCucBoEv });
  const kDepthB = await dieuPhoiCua5Dao({ ten: 'Dây thun T4024', attributes: { evidence: [{ nested: { text: 'nhựa PVC xanh' } }] }, k: 5, bundleSha: outEv.manifest.bundleSha, goiDao: boGoiCucBoEv });
  const nSpaceW = await goiBuoc0Ev({ ten: 'Hàng mẫu', attributes: { evidence: 'Thông số: 220V Chất liệu: đồng thau Tên gốc: Van bi đồng' } });
  const nSpaceL = await boGoiCucBoEv('dao_1_buoc0', '', { ten: 'Hàng mẫu', attributes: { evidence: 'Thông số: 220V Chất liệu: đồng thau Tên gốc: Van bi đồng' } });
  const protoResW = await goiBuoc0Ev({ ten: 'bộ lọc khí nén đặc thù kiểm prototype', attributes: {} });
  const protoCucBoRes = await boGoiCucBoEv('dao_1_buoc0', '', { ten: 'bộ lọc khí nén đặc thù kiểm prototype', attributes: {} });
  const protoTatLocal = traCuaTatTuDienChuan({ moTaKhach: 'bộ lọc khí nén đặc thù kiểm prototype', thuocTinh: {} }, dsTdcEv);
  ca('#3033/#3036: boc nhan OCR (ke ca tach dau cach), chan URL/thong so tran DN15/24V/10kV/100psi, chan ty le 01/12, khoa Object.prototype that va tach khoaDem do sau 2',
    kqDucProto.trangThai === 'DA_DUC_CHUAN'
    && n1W.cauTruyVanCuaA === 'bơm nước'
    && n1L.cauTruyVanCuaA === 'bơm nước'
    && !n2W.cauTruyVanCuaA?.includes('tên gốc')
    && !n2L.cauTruyVanCuaA?.includes('tên gốc')
    && n4W.cauTruyVanCuaA === 'van bi đồng'
    && n4L.cauTruyVanCuaA === 'van bi đồng'
    && !String(n4W.cauTruyVanPhu || '').includes('example.org')
    && !String(n4L.cauTruyVanPhu || '').includes('example.org')
    && nSpaceW.cauTruyVanCuaA === 'đồng thau'
    && nSpaceL.cauTruyVanCuaA === 'đồng thau'
    && !String(nSpaceW.cauTruyVanPhu || '').includes('chất liệu:')
    && !String(nSpaceL.cauTruyVanPhu || '').includes('chất liệu:')
    && nTranW.cauTruyVanCuaA === null
    && nTranL.cauTruyVanCuaA === null
    && nPipeTyLe.body.trangThai !== 'TRUNG_CUA_TAT'
    && protoResW.cuaTatTrung === false
    && protoCucBoRes.cuaTatTrung === false
    && protoTatLocal.trangThai === 'CAN_HOI_NGAY_TU_TU_DIEN_CHUAN'
    && Array.isArray(protoTatLocal.thuocTinhThieu)
    && protoTatLocal.thuocTinhThieu.includes('toString')
    && kDepthA.khoaDem !== kDepthB.khoaDem,
    JSON.stringify({ kqDucProtoSt: kqDucProto.trangThai, n1W, n1L, n2W, n2L, n4W, n4L, nSpaceW, nSpaceL, nTranW, nTranL, pipeSt: nPipeTyLe.body.trangThai, protoResW, protoTatLocal, protoCucBoRes, kA: kDepthA.khoaDem, kB: kDepthB.khoaDem }));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`test-cloudflare-5-dao: ${xanh} passed, ${do_} failed`);
if (do_ > 0) process.exit(1);
