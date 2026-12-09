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
  dieuPhoiCua5Dao,
  taoBoThucThi5DaoCucBo,
  kiemDoiChung5DaoVoiNha,
} = require('../lib/cloudflare/nam-dao-cf.js');

const cuaWorker = (await import(pathToFileURL(path.join(GOC, 'cloudflare/5-dao/cua-worker.mjs')).href)).default;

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
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`test-cloudflare-5-dao: ${xanh} passed, ${do_} failed`);
if (do_ > 0) process.exit(1);
