#!/usr/bin/env node
/**
 * scripts/cloudflare/kiem-van-hanh-5-dao.mjs
 * CLI kiem chung van hanh va bao mat cho Cua Tong 5 Dao Cloudflare (Chang CF-4).
 *
 * Dung:
 *   node scripts/cloudflare/kiem-van-hanh-5-dao.mjs [--che-do BAT_CONG_KHAI] [--url-cua https://...] [--bao-cao <tep-ngoai-repo>] [--json]
 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC_MAC_DINH = path.resolve(__dirname, '..', '..');

const {
  CHE_DO_CHUYEN_TAI_HOP_LE,
  tinhCacheControlDenNuaDemVn,
  phanTuyenBien5Dao,
  kiemPhu16ApiCf,
} = require('../../lib/cloudflare/nam-dao-cf.js');

function docThamSo(argv) {
  const kq = {
    cheDo: 'BAT_CONG_KHAI',
    urlCua: null,
    baoCaoPath: null,
    json: false,
    help: false,
  };
  const docVal = (i, tenCo) => {
    const val = argv[i];
    if (!val || val.startsWith('--')) {
      console.error(`LOI: thieu gia tri sau ${tenCo}`);
      process.exit(2);
    }
    return val;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') kq.help = true;
    else if (a === '--json') kq.json = true;
    else if (a === '--che-do') kq.cheDo = docVal(++i, '--che-do');
    else if (a.startsWith('--che-do=')) kq.cheDo = a.slice('--che-do='.length);
    else if (a === '--url-cua') kq.urlCua = docVal(++i, '--url-cua');
    else if (a.startsWith('--url-cua=')) kq.urlCua = a.slice('--url-cua='.length);
    else if (a === '--bao-cao') kq.baoCaoPath = docVal(++i, '--bao-cao');
    else if (a.startsWith('--bao-cao=')) kq.baoCaoPath = a.slice('--bao-cao='.length);
    else {
      console.error(`LOI: co khong ho tro ${a}`);
      process.exit(2);
    }
  }
  if (!CHE_DO_CHUYEN_TAI_HOP_LE.includes(kq.cheDo)) {
    console.error(`LOI: --che-do phai thuoc ${CHE_DO_CHUYEN_TAI_HOP_LE.join(', ')}`);
    process.exit(2);
  }
  if (kq.urlCua) {
    let parsed;
    try {
      parsed = new URL(kq.urlCua);
    } catch {
      console.error(`LOI: --url-cua khong hop le: ${kq.urlCua}`);
      process.exit(2);
    }
    if (parsed.protocol !== 'https:') {
      console.error(`LOI: --url-cua bat buoc dung https: ${kq.urlCua}`);
      process.exit(2);
    }
  }
  return kq;
}

function kiemDuongDanAnToan(tepRa) {
  const raAbs = path.resolve(tepRa);
  const gocAbs = path.resolve(GOC_MAC_DINH);
  const dataAbs = path.join(gocAbs, 'data');
  if (
    raAbs === gocAbs
    || raAbs.startsWith(`${gocAbs}${path.sep}`)
    || raAbs === dataAbs
    || raAbs.startsWith(`${dataAbs}${path.sep}`)
  ) {
    console.error(`LOI: cam ghi bao cao van hanh vao repo hoac data/: ${raAbs}`);
    process.exit(2);
  }
  return raAbs;
}

function docJsoncAnToan(tepAbs) {
  const raw = fs.readFileSync(tepAbs, 'utf8');
  const sach = raw
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n');
  return JSON.parse(sach);
}

function kiemWranglerAnToan() {
  const cuaPath = path.join(GOC_MAC_DINH, 'cloudflare', '5-dao', 'wrangler.cua.jsonc');
  const daoPath = path.join(GOC_MAC_DINH, 'cloudflare', '5-dao', 'wrangler.dao.jsonc');
  const cuaJson = docJsoncAnToan(cuaPath);
  const daoJson = docJsoncAnToan(daoPath);

  const varsCua = cuaJson?.vars || {};
  const varsDao = daoJson?.vars || {};
  const loi = [];
  if (varsCua.TAM_DUNG_PHEU !== '1') loi.push('wrangler.cua.jsonc phai dat mac dinh TAM_DUNG_PHEU = "1"');
  if (varsCua.CHE_DO_CHUYEN_TAI !== 'TAT') loi.push('wrangler.cua.jsonc phai dat mac dinh CHE_DO_CHUYEN_TAI = "TAT"');
  for (const kBiMat of ['CUA_BEARER_TOKEN', 'DAO_BEARER_TOKEN', 'CF_CACHE_PURGE_TOKEN', 'API_TOKEN']) {
    if (varsCua[kBiMat] || varsDao[kBiMat]) {
      loi.push(`Lo khoa bi mat ${kBiMat} trong wrangler vars`);
    }
  }
  return {
    dat: loi.length === 0,
    tamDungPheu: varsCua.TAM_DUNG_PHEU ?? null,
    cheDoChuyenTai: varsCua.CHE_DO_CHUYEN_TAI ?? null,
    loi,
  };
}

function chayMaTranPhanTuyen({ cuaPhanTuyen }) {
  const caList = [
    // 1..9: Luon chan private ve .120 o moi che do (ke ca BAT_CONG_KHAI)
    { id: 'auth-tax', req: { method: 'GET', pathname: '/api/tax', search: '?hs=39261000', headers: { Authorization: 'Bearer abc' }, cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'cookie-gir', req: { method: 'GET', pathname: '/api/gir', search: '', headers: { Cookie: 'oz_sid=123' }, cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'noi-bo-header', req: { method: 'GET', pathname: '/api/tax', search: '?hs=84137099', headers: { 'x-oz-noi-bo': '1' }, cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'feedback-post', req: { method: 'POST', pathname: '/api/feedback', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'tariff-admin', req: { method: 'POST', pathname: '/api/tariff', search: '?op=admin_update', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'ho-so-ma', req: { method: 'GET', pathname: '/api/ho-so-ma', search: '?n4=8413', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'declaration-check', req: { method: 'POST', pathname: '/api/declaration-check', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'dataset-demand', req: { method: 'GET', pathname: '/api/dataset', search: '?resource=demand', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'dataset-oz', req: { method: 'GET', pathname: '/api/dataset', search: '?resource=oz_precedents', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'search-match', req: { method: 'POST', pathname: '/api/search', search: '?mode=match', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'put-write', req: { method: 'PUT', pathname: '/api/tax', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'admin-overview', req: { method: 'GET', pathname: '/api/admin/overview', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    // 13..18: Che do TAT & CF_TRUC_TIEP
    { id: 'tat-tax', req: { method: 'GET', pathname: '/api/tax', search: '?hs=39261000', cheDoChuyenTai: 'TAT' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'CHUYEN_TIEP_120', expectCache: false },
    { id: 'tax-public-cache', req: { method: 'GET', pathname: '/api/tax', search: '?hs=39261000', cheDoChuyenTai: 'CHI_TRUC_TIEP' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'BIEN_DEM_CONG_KHAI', expectCache: true, expectTag: 'hs-public-data, hs-tax, hs-tax-3926' },
    { id: 'tax-name-nocache', req: { method: 'GET', pathname: '/api/tax', search: '?hs=39261000&name=op+lung', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'CHUYEN_TIEP_120', expectCache: false },
    { id: 'gir-public-cache', req: { method: 'GET', pathname: '/api/gir', search: '', cheDoChuyenTai: 'CHI_TRUC_TIEP' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'BIEN_DEM_CONG_KHAI', expectCache: true, expectTag: 'hs-public-data' },
    { id: 'legal-status-miss-nocache', req: { method: 'GET', pathname: '/api/dataset', search: '?resource=legal_status&so=999', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'CHUYEN_TIEP_120', expectCache: false },
    { id: 'health-nocache', req: { method: 'GET', pathname: '/api/health', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'CHUYEN_TIEP_120', expectCache: false },
    // 19..24: CF_5_DAO_SONG_SONG qua CHI_TRUC_TIEP, BONG_5_DAO, BAT_CONG_KHAI
    { id: 'suggest-chi-truc-tiep', req: { method: 'POST', pathname: '/api/suggest', search: '', cheDoChuyenTai: 'CHI_TRUC_TIEP' }, expectTang: 'CF_5_DAO_SONG_SONG', expectHanhDong: 'CHUYEN_TIEP_120', expectCache: false },
    { id: 'suggest-bong-5-dao', req: { method: 'POST', pathname: '/api/suggest', search: '', cheDoChuyenTai: 'BONG_5_DAO' }, expectTang: 'CF_5_DAO_SONG_SONG', expectHanhDong: 'CHUYEN_TIEP_120_KEM_BONG_5_DAO', expectCache: false },
    { id: 'search-bong-5-dao', req: { method: 'GET', pathname: '/api/search', search: '?q=may+bom', cheDoChuyenTai: 'BONG_5_DAO' }, expectTang: 'CF_5_DAO_SONG_SONG', expectHanhDong: 'CHUYEN_TIEP_120_KEM_BONG_5_DAO', expectCache: false },
    { id: 'v2-cf-tra-bat', req: { method: 'GET', pathname: '/api/v2/cf-tra', search: '?q=may+bom', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_5_DAO_SONG_SONG', expectHanhDong: 'PHUC_VU_5_DAO_CO_DU_PHONG_120', expectCache: false },
    { id: 'search-cf-5-dao-bat', req: { method: 'GET', pathname: '/api/search', search: '?q=may+bom&che_do=cf_5_dao', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_5_DAO_SONG_SONG', expectHanhDong: 'PHUC_VU_5_DAO_CO_DU_PHONG_120', expectCache: false },
    { id: 'suggest-tien-loc-bat', req: { method: 'POST', pathname: '/api/suggest', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_5_DAO_SONG_SONG', expectHanhDong: 'TIEN_LOC_5_DAO_ROI_CHUYEN_120', expectCache: false },
    // 25..32: Bao phu dau / cuoi, extract_specs, resource kin, OPTIONS CORS va products?stats=1
    { id: 'trailing-slash-demand', req: { method: 'GET', pathname: '/api/dataset/', search: '?resource=demand', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'trailing-slash-ho-so-ma', req: { method: 'GET', pathname: '/api/ho-so-ma/', search: '?n4=8413', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'trailing-slash-feedback', req: { method: 'POST', pathname: '/api/feedback/', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'classify-extract-specs', req: { method: 'POST', pathname: '/api/classify', search: '?mode=extract_specs', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'dataset-trademark-kin', req: { method: 'GET', pathname: '/api/dataset', search: '?resource=trademark', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'options-preflight-auth', req: { method: 'OPTIONS', pathname: '/api/tax', search: '', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Headers': 'content-type, authorization' }, cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'NOI_BO_120_RIENG_TU', expectHanhDong: 'DI_THANG_120_KHONG_DEM', expectCache: false },
    { id: 'products-stats-nocache', req: { method: 'GET', pathname: '/api/dataset', search: '?resource=products&stats=1', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'CHUYEN_TIEP_120', expectCache: false },
    { id: 'so-tay-questions-post-nocache', req: { method: 'POST', pathname: '/api/so-tay-questions', search: '', cheDoChuyenTai: 'BAT_CONG_KHAI' }, expectTang: 'CF_TRUC_TIEP', expectHanhDong: 'CHUYEN_TIEP_120', expectCache: false },
  ];

  const loi = [];
  for (const c of caList) {
    const kqNha = phanTuyenBien5Dao(c.req);
    const kqCua = cuaPhanTuyen(c.req);
    if (JSON.stringify(kqNha) !== JSON.stringify(kqCua)) {
      loi.push(`${c.id}: lech parity giua nam-dao-cf.js va cua-worker.mjs`);
      continue;
    }
    if (kqNha.tang !== c.expectTang) loi.push(`${c.id}: tang=${kqNha.tang} != ${c.expectTang}`);
    if (kqNha.hanhDong !== c.expectHanhDong) loi.push(`${c.id}: hanhDong=${kqNha.hanhDong} != ${c.expectHanhDong}`);
    if (kqNha.choPhepDemBien !== c.expectCache) loi.push(`${c.id}: choPhepDemBien=${kqNha.choPhepDemBien} != ${c.expectCache}`);
    if (c.expectTag && kqNha.cacheTag !== c.expectTag) loi.push(`${c.id}: cacheTag=${kqNha.cacheTag} != ${c.expectTag}`);
  }
  return { dat: loi.length === 0, tongCa: caList.length, soLoi: loi.length, loi };
}

function kiemTranNuaDemVn({ cuaTinhCache }) {
  const t30s = Date.parse('2026-12-31T16:59:30.000Z'); // 23:59:30+07:00
  const tHalfSec = Date.parse('2026-12-31T16:59:59.500Z'); // 23:59:59.500+07:00
  const cc30 = tinhCacheControlDenNuaDemVn(t30s, 86400, 3600);
  const cc30Cua = cuaTinhCache(t30s, 86400, 3600);
  const ccHalf = tinhCacheControlDenNuaDemVn(tHalfSec, 86400, 3600);
  const ccHalfCua = cuaTinhCache(tHalfSec, 86400, 3600);
  const dat = cc30 === 'public, max-age=29' && cc30 === cc30Cua && ccHalf === 'no-store' && ccHalf === ccHalfCua;
  return { dat, cc30, ccHalf };
}

async function main() {
  const args = docThamSo(process.argv.slice(2));
  if (args.help) {
    console.log('Dung: node scripts/cloudflare/kiem-van-hanh-5-dao.mjs [--che-do BAT_CONG_KHAI] [--url-cua https://...] [--bao-cao <tep-ngoai-repo>] [--json]');
    return;
  }

  const cuaMod = await import(pathToFileURL(path.join(GOC_MAC_DINH, 'cloudflare', '5-dao', 'cua-worker.mjs')).href);
  const phu16 = kiemPhu16ApiCf({ thuMucGoc: GOC_MAC_DINH });
  const wrangler = kiemWranglerAnToan();
  const maTran = chayMaTranPhanTuyen({ cuaPhanTuyen: cuaMod.phanTuyenBien5Dao });
  const nuaDem = kiemTranNuaDemVn({ cuaTinhCache: cuaMod.tinhCacheControlDenNuaDemVn });

  let kiemCuaThat = null;
  if (args.urlCua) {
    const skRes = await fetch(new URL('/suc-khoe', args.urlCua).toString());
    const skJson = await skRes.json().catch(() => null);
    let sk5Json = null;
    let sk5Status = null;
    const token = String(process.env.CUA_BEARER_TOKEN || '').trim();
    if (token) {
      const r5 = await fetch(new URL('/suc-khoe-5-dao', args.urlCua).toString(), {
        headers: { authorization: `Bearer ${token}` },
      });
      sk5Status = r5.status;
      sk5Json = await r5.json().catch(() => null);
    }
    kiemCuaThat = {
      ok: skRes.ok && Boolean(skJson?.ok) && (!token || (sk5Status === 200 && Boolean(sk5Json?.ok))),
      sucKhoeStatus: skRes.status,
      sucKhoe: skJson,
      sucKhoe5DaoStatus: sk5Status,
      sucKhoe5Dao: sk5Json,
    };
  }

  const ok = Boolean(
    phu16.dat
    && wrangler.dat
    && maTran.dat
    && nuaDem.dat
    && (!kiemCuaThat || kiemCuaThat.ok),
  );

  const out = {
    ok,
    cheDoKiem: args.cheDo,
    phu16Api: { dat: phu16.dat, soTepThucTe: phu16.soTepThucTe, soTepTrongBang: phu16.soTepTrongBang },
    wrangler,
    maTranPhanTuyen: maTran,
    nuaDemVn: nuaDem,
    ...(kiemCuaThat ? { kiemCuaThat } : {}),
  };

  if (args.baoCaoPath) {
    const absPath = kiemDuongDanAnToan(args.baoCaoPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  }

  if (args.json) {
    console.log(JSON.stringify(out, null, 2));
  } else {
    console.log(
      `Kiem van hanh 5 dao CF: ok=${out.ok}, api=${phu16.soTepThucTe}/${phu16.soTepTrongBang}, maTran=${maTran.tongCa - maTran.soLoi}/${maTran.tongCa}, nuaDem=${nuaDem.dat}`,
    );
  }
  if (!ok) process.exit(1);
}

main().catch((err) => {
  console.error('LOI:', err?.message || err);
  process.exit(1);
});
