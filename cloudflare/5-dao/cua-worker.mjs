// cloudflare/5-dao/cua-worker.mjs — Worker Cua Tong oz-hs-cua (ES Module, khong thu vien ngoai).
// Dieu phoi 5 dao (10 tai khoan chia 5 cap du phong) sau lop bao ve Bearer + Cache-Control an toan.

const encoder = new TextEncoder();

export const SO_DO_5_DAO = Object.freeze({
  dao_1_buoc0: ['tk1', 'tk2'],
  dao_2_chi_muc: ['tk3', 'tk4'],
  dao_3_do_thi: ['tk5', 'tk6'],
  dao_4_goi_bac: ['tk7', 'tk8'],
  dao_5_thue_chinh_sach: ['tk9', 'tk10'],
});

export const CHE_DO_CHUYEN_TAI_HOP_LE = Object.freeze(['TAT', 'CHI_TRUC_TIEP', 'BONG_5_DAO', 'BAT_CONG_KHAI']);

const DUONG_RIENG_TU_TUYET_DOI = new Set([
  '/admin',
  '/api/admin',
  '/api/feedback',
  '/api/tariff',
  '/api/versions',
  '/api/version',
  '/api/version/diff',
  '/api/version-diff',
  '/api/ho-so-ma',
  '/api/ho-so',
  '/api/declaration-check',
  '/api/declaration-sheet',
  '/api/dispute-draft',
  '/api/oz-precedents',
  '/api/errors',
  '/api/demand',
  '/api/match',
  '/api/trademark',
  '/api/confusion-pairs',
  '/api/evidence-pack',
  '/api/kiem-vet',
  '/api/goi-bac',
  '/api/extract-specs',
]);

const DUONG_CF_TRUC_TIEP = new Set([
  '/api/tax',
  '/api/notes',
  '/api/kg_chapter',
  '/api/customs-types',
  '/api/customs-types/recommend',
  '/api/destination-facts',
  '/api/so-tay-questions',
  '/api/gir',
  '/api/health',
  '/api/dataset',
  '/api/conflicts',
  '/api/precedents',
  '/api/legal-docs',
  '/api/tree',
  '/api/wco-opinions',
  '/api/chapters',
  '/api/materials',
  '/api/ministries',
  '/api/policy-procedures',
  '/api/data-quality',
  '/openapi.json',
  '/community-data.json',
  '/llms.txt',
  '/api-guide.json',
  '/robots.txt',
  '/sitemap.xml',
]);

// Allowlist 23 tai nguyen /api/dataset mo cong khai trong lib/public-access.js (KHONG gom 'demand').
const RESOURCE_DATASET_CONG_KHAI = new Set([
  'kg_stats',
  'chapters',
  'conflicts',
  'precedents',
  'hieu_luc_sap_doi',
  'hs_tree',
  'wco_opinions',
  'materials',
  'material_taxonomy',
  'ministries',
  'legal_docs',
  'legal_doc',
  'policy_procedures',
  'products',
  'accuracy',
  'data_quality',
  'declaration_fields',
  'chapter_declaration_fields',
  'attribute_synonyms',
  'ktcn_regime',
  'legal_status',
  'rui_ro_phan_loai',
  'gir',
]);

export function chuanCheDoChuyenTai(raw) {
  const s = String(raw || '').trim().toUpperCase();
  return CHE_DO_CHUYEN_TAI_HOP_LE.includes(s) ? s : 'TAT';
}

function docHeaderKhongHoaThuong(headers, tenHeader) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return String(headers.get(tenHeader) || '').trim();
  }
  const target = tenHeader.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (String(k).toLowerCase() === target) {
      return String(v || '').trim();
    }
  }
  return '';
}

export function tinhCacheControlDenNuaDemVn(nowMs = Date.now(), maxAgeGiay = 86400, swrGiay = 3600) {
  const t = Number(nowMs);
  const vnMs = (Number.isFinite(t) ? t : Date.now()) + 7 * 3600 * 1000;
  const ngayMs = 86400000;
  const trongNgayMs = vnMs - Math.floor(vnMs / ngayMs) * ngayMs;
  const conLaiGiay = Math.floor((ngayMs - trongNgayMs) / 1000);
  if (conLaiGiay <= 1) return 'no-store';
  const age = Math.max(1, Math.min(Math.floor(Number(maxAgeGiay) || 86400), conLaiGiay - 1));
  const conDu = Math.max(0, conLaiGiay - 1 - age);
  const swr = Math.max(0, Math.min(Math.floor(Number(swrGiay) || 0), conDu));
  return swr > 0
    ? `public, max-age=${age}, stale-while-revalidate=${swr}`
    : `public, max-age=${age}`;
}

export function phanTuyenBien5Dao({
  method = 'GET',
  pathname = '/',
  search = '',
  headers = {},
  cheDoChuyenTai = 'TAT',
  batTimKiemBien = false,
  nowMs = Date.now(),
} = {}) {
  const methodUpper = String(method || 'GET').trim().toUpperCase();
  const rawPath = String(pathname || '/').trim() || '/';
  const cleanPath = rawPath.length > 1 ? (rawPath.replace(/\/+$/, '') || '/') : '/';
  const rawSearch = String(search || '').startsWith('?') ? String(search || '').slice(1) : String(search || '');
  const params = new URLSearchParams(rawSearch);
  const cheDo = chuanCheDoChuyenTai(cheDoChuyenTai);

  const authHeader = docHeaderKhongHoaThuong(headers, 'authorization');
  const cookieHeader = docHeaderKhongHoaThuong(headers, 'cookie');
  const apiKeyHeader = docHeaderKhongHoaThuong(headers, 'x-api-key');
  const noiBoHeader = docHeaderKhongHoaThuong(headers, 'x-oz-noi-bo');
  if (authHeader || cookieHeader || apiKeyHeader || noiBoHeader) {
    return {
      tang: 'NOI_BO_120_RIENG_TU',
      cheDo,
      hanhDong: 'DI_THANG_120_KHONG_DEM',
      lyDo: 'co-xac-thuc-hoac-noi-bo',
      cacheControl: 'private, no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  if (methodUpper === 'OPTIONS') {
    const acrh = docHeaderKhongHoaThuong(headers, 'access-control-request-headers').toLowerCase();
    if (acrh.includes('authorization') || acrh.includes('x-api-key') || acrh.includes('x-oz-noi-bo')) {
      return {
        tang: 'NOI_BO_120_RIENG_TU',
        cheDo,
        hanhDong: 'DI_THANG_120_KHONG_DEM',
        lyDo: 'preflight-co-xac-thuc',
        cacheControl: 'private, no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
  }

  if (!['GET', 'HEAD', 'POST', 'OPTIONS'].includes(methodUpper)) {
    return {
      tang: 'NOI_BO_120_RIENG_TU',
      cheDo,
      hanhDong: 'DI_THANG_120_KHONG_DEM',
      lyDo: 'phuong-thuc-ghi',
      cacheControl: 'private, no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  const mode = (params.get('mode') || '').trim();
  const resource = (params.get('resource') || '').trim();
  const laDuongRiengTu = DUONG_RIENG_TU_TUYET_DOI.has(cleanPath)
    || cleanPath.startsWith('/admin/')
    || cleanPath.startsWith('/api/admin/')
    || cleanPath.startsWith('/api/mkt/')
    || (cleanPath === '/api/search' && mode === 'match')
    || (cleanPath === '/api/classify' && ['check', 'extract_specs'].includes(mode))
    || (cleanPath === '/api/describe' && ['sheet', 'ho_so', 'dispute', 'sourcing'].includes(mode))
    || (cleanPath === '/api/dataset' && Boolean(resource) && !RESOURCE_DATASET_CONG_KHAI.has(resource));

  if (laDuongRiengTu) {
    return {
      tang: 'NOI_BO_120_RIENG_TU',
      cheDo,
      hanhDong: 'DI_THANG_120_KHONG_DEM',
      lyDo: 'duong-noi-bo-hoac-to-khai',
      cacheControl: 'private, no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  const laTepTrucTiep = DUONG_CF_TRUC_TIEP.has(cleanPath)
    || cleanPath.startsWith('/api/legal-docs/')
    || cleanPath.startsWith('/api/customs-types/')
    || cleanPath.startsWith('/api/policy-procedures/');
  const laDuongTrucTiep = (laTepTrucTiep && ['GET', 'HEAD', 'OPTIONS'].includes(methodUpper))
    || (cleanPath === '/api/so-tay-questions' && methodUpper === 'POST');

  const laDuong5Dao = ((cleanPath === '/api/v2/cf-tra' || cleanPath === '/api/search') && ['GET', 'HEAD', 'OPTIONS'].includes(methodUpper))
    || (['/api/suggest', '/api/classify', '/api/describe', '/api/identify'].includes(cleanPath) && (methodUpper === 'POST' || methodUpper === 'OPTIONS'));

  const tang = laDuongTrucTiep
    ? 'CF_TRUC_TIEP'
    : (laDuong5Dao ? 'CF_5_DAO_SONG_SONG' : 'CHUA_PHAN_TUYEN');

  if (cheDo === 'TAT') {
    return {
      tang,
      cheDo,
      hanhDong: 'CHUYEN_TIEP_120',
      lyDo: 'che-do-tat',
      cacheControl: null,
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  if (methodUpper === 'OPTIONS') {
    return {
      tang,
      cheDo,
      hanhDong: 'OPTIONS_CONG_KHAI',
      lyDo: 'preflight-cong-khai',
      cacheControl: 'no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  if (laDuongTrucTiep) {
    const coTenHoacCongDung = Boolean((params.get('name') || '').trim() || (params.get('purpose') || '').trim());
    const laLegalStatusCoSoHieu = cleanPath === '/api/dataset'
      && resource === 'legal_status'
      && Boolean((params.get('so') || params.get('ten') || params.get('code') || params.get('so_hieu') || '').trim());
    const laProductsStats = cleanPath === '/api/dataset'
      && resource === 'products'
      && Boolean((params.get('stats') || '').trim());
    const laDatasetThieuResource = cleanPath === '/api/dataset' && !resource;
    const laKhongDemBien = (cleanPath === '/api/tax' && coTenHoacCongDung)
      || cleanPath === '/api/health'
      || cleanPath === '/api/so-tay-questions'
      || (cleanPath === '/api/dataset' && (
        resource === 'kg_stats'
        || laLegalStatusCoSoHieu
        || laProductsStats
        || laDatasetThieuResource
      ));
    if (laKhongDemBien) {
      return {
        tang: 'CF_TRUC_TIEP',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120',
        lyDo: 'nhanh-dong-khong-dem',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }

    let cacheTag = 'hs-public-data';
    if (cleanPath === '/api/tax') {
      const ma4 = String(params.get('hs') || '').replace(/\D/g, '').slice(0, 4);
      cacheTag = ma4.length === 4 ? `hs-public-data, hs-tax, hs-tax-${ma4}` : 'hs-public-data, hs-tax';
    }
    return {
      tang: 'CF_TRUC_TIEP',
      cheDo,
      hanhDong: 'BIEN_DEM_CONG_KHAI',
      lyDo: 'duong-doc-cong-khai',
      cacheControl: tinhCacheControlDenNuaDemVn(nowMs, 86400, 3600),
      cacheTag,
      choPhepDemBien: true,
    };
  }

  if (laDuong5Dao) {
    if (cleanPath === '/api/identify') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120',
        lyDo: 'identify-doi-xac-thuc',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    if (cheDo === 'CHI_TRUC_TIEP') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120',
        lyDo: 'chi-mo-truc-tiep',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    if (cheDo === 'BONG_5_DAO') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'CHUYEN_TIEP_120_KEM_BONG_5_DAO',
        lyDo: 'chay-bong-5-dao',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    const cheDoSearch = (params.get('che_do') || '').trim();
    const laPhucVu5Dao = (cleanPath === '/api/v2/cf-tra')
      || (cleanPath === '/api/search' && (cheDoSearch === 'cf_5_dao' || (Boolean(batTimKiemBien) && !['luat', 'tri_thuc'].includes(cheDoSearch))));
    if (laPhucVu5Dao) {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'PHUC_VU_5_DAO_CO_DU_PHONG_120',
        lyDo: 'phuc-vu-5-dao-d1',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    if (methodUpper === 'POST') {
      return {
        tang: 'CF_5_DAO_SONG_SONG',
        cheDo,
        hanhDong: 'TIEN_LOC_5_DAO_ROI_CHUYEN_120',
        lyDo: 'tien-loc-5-dao',
        cacheControl: 'no-store',
        cacheTag: null,
        choPhepDemBien: false,
      };
    }
    return {
      tang: 'CF_5_DAO_SONG_SONG',
      cheDo,
      hanhDong: 'CHUYEN_TIEP_120_KEM_BONG_5_DAO',
      lyDo: 'search-thuong-kem-bong',
      cacheControl: 'no-store',
      cacheTag: null,
      choPhepDemBien: false,
    };
  }

  return {
    tang: 'CHUA_PHAN_TUYEN',
    cheDo,
    hanhDong: 'CHUYEN_TIEP_120',
    lyDo: 'mac-dinh-origin',
    cacheControl: null,
    cacheTag: null,
    choPhepDemBien: false,
  };
}

function phanHoiJson(duLieu, { status = 200, cacheControl = 'private, no-store', headers = {} } = {}) {
  const chuanCache = status >= 400 ? 'private, no-store' : cacheControl;
  const h = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': chuanCache,
    vary: 'Authorization, Origin',
    ...headers,
  });
  if (status >= 400) {
    h.delete('cache-tag');
    h.delete('etag');
  }
  return new Response(JSON.stringify(duLieu), { status, headers: h });
}

async function soSanhHangThoiGian(a, b) {
  const sA = String(a ?? '');
  const sB = String(b ?? '');
  if (!sA || !sB) return false;
  const key = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const [sigA, sigB] = await Promise.all([
    crypto.subtle.sign('HMAC', key, encoder.encode(sA)),
    crypto.subtle.sign('HMAC', key, encoder.encode(sB)),
  ]);
  const arrA = new Uint8Array(sigA);
  const arrB = new Uint8Array(sigB);
  let diff = arrA.length ^ arrB.length;
  for (let i = 0; i < arrA.length; i += 1) {
    diff |= arrA[i] ^ arrB[i];
  }
  return diff === 0;
}

async function xacThucBearer(request, env) {
  const expected = String(env?.CUA_BEARER_TOKEN || '').trim();
  if (!expected) return false;
  const auth = String(request.headers.get('authorization') || '');
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (!m) return false;
  return soSanhHangThoiGian(m[1].trim(), expected);
}

async function bamHex(s) {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(String(s ?? '')));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function chonBanSao(capTaiKhoan, khoa) {
  const hex = (await bamHex(khoa)).slice(0, 8);
  const n = Number.parseInt(hex, 16);
  const idx = n - Math.floor(n / capTaiKhoan.length) * capTaiKhoan.length;
  return capTaiKhoan[idx];
}

async function goiDaoVoiDuPhong({ daoId, capTaiKhoan, khoaBam, pathDuong, body, goiBanSao }) {
  const chinh = await chonBanSao(capTaiKhoan, khoaBam);
  const duPhong = capTaiKhoan.find((t) => t !== chinh) || null;
  const ds = duPhong ? [chinh, duPhong] : [chinh];
  let chuyenBan = 0;

  for (let i = 0; i < ds.length; i += 1) {
    const tk = ds[i];
    try {
      const kq = await goiBanSao(daoId, tk, pathDuong, body);
      return { ok: true, daoId, tk, chuyenBan, kq };
    } catch (err) {
      if (i + 1 < ds.length) {
        chuyenBan += 1;
      } else {
        return { ok: false, daoId, tk, chuyenBan, loi: err?.message || 'loi-ban-sao' };
      }
    }
  }
  return { ok: false, daoId, tk: null, chuyenBan, loi: 'khong-co-ban-sao' };
}

function docBanDoUrlTaiKhoan(env) {
  if (!env?.URL_10_TAI_KHOAN_JSON) return {};
  try {
    const parsed = JSON.parse(String(env.URL_10_TAI_KHOAN_JSON));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function macDinhGoiBanSao(env) {
  const banDoUrl = docBanDoUrlTaiKhoan(env);
  const tokenDao = String(env?.DAO_BEARER_TOKEN || '').trim();
  const taoHeaders = () => {
    const h = { 'content-type': 'application/json' };
    if (tokenDao) h.authorization = `Bearer ${tokenDao}`;
    return h;
  };
  const fetcher = typeof env?.__FETCH === 'function' ? env.__FETCH : fetch;

  return async (daoId, tk, pathDuong, body) => {
    const headers = taoHeaders();
    let bodyStr;
    try {
      bodyStr = JSON.stringify(body);
    } catch {
      bodyStr = tuanTuHoaAnToanKhoaDem(body);
    }

    const binding = env?.[tk] || env?.[`DAO_${tk.toUpperCase()}`];
    if (binding && typeof binding.fetch === 'function') {
      const res = await binding.fetch(new Request(`https://dao.internal${pathDuong}`, {
        method: 'POST',
        headers,
        body: bodyStr,
      }));
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      return res.json();
    }

    const rawUrl = env?.[`URL_${tk.toUpperCase()}`] || banDoUrl[tk];
    if (rawUrl) {
      const target = new URL(pathDuong, String(rawUrl));
      if (target.protocol !== 'https:') {
        throw new Error(`URL dao khong an toan (${tk}): bat buoc https`);
      }
      const res = await fetcher(target.toString(), {
        method: 'POST',
        headers,
        body: bodyStr,
      });
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      return res.json();
    }

    throw new Error(`Thieu service binding hoac URL HTTPS cho ${daoId}:${tk}`);
  };
}

export function taoDanhSachTruyVan5Dao(tenSach, cauTruyVanCuaA, cauTruyVanPhu = null) {
  const ds = [];
  const them = (s) => {
    const clean = String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (clean.length >= 2 && !ds.includes(clean)) ds.push(clean);
  };
  them(tenSach);
  them(cauTruyVanCuaA);
  them(cauTruyVanPhu);
  const manhDau = String(tenSach ?? '').split(/\s*[/|;\n]+\s*/)[0];
  if (manhDau) them(manhDau);
  return ds;
}

function hopNhatUngVien({ r1, r2, r3, gioiHan = 18 }) {
  const trongSo = {
    K_THUONG_MAI: 30,
    K_THUC_THE: 26,
    K_DE_NHAM: 24,
    K_BIEU_THUE: 22,
    K_TIEN_LE: 18,
    K_CAU_LUAT: 16,
    K_LOAI_TRU_DO_THI: 16,
    K_LIEN_TUONG: 14,
  };
  const map = new Map();
  const nap = (arr) => {
    for (let i = 0; i < (arr || []).length; i += 1) {
      const x = arr[i];
      if (!/^\d{4}$/.test(x?.ma4 || '') || x.ma4.startsWith('98')) continue;
      const hang = Number.isFinite(x?.hang) && x.hang >= 1 ? x.hang : (i + 1);
      if (!map.has(x.ma4)) {
        map.set(x.ma4, {
          ma4: x.ma4,
          kenh: [],
          hangTheoKenh: new Map(),
          hang,
          coHatGiongChinh: false,
        });
      }
      const m = map.get(x.ma4);
      if (x.kenh) {
        const cu = m.hangTheoKenh.get(x.kenh);
        if (cu == null || hang < cu) m.hangTheoKenh.set(x.kenh, hang);
        if (!m.kenh.includes(x.kenh)) m.kenh.push(x.kenh);
        if ((x.kenh === 'K_THUONG_MAI' || x.kenh === 'K_THUC_THE') && hang <= 3) m.coHatGiongChinh = true;
        if (x.kenh === 'K_DE_NHAM' && hang <= 2) m.coHatGiongChinh = true;
      }
      if (hang < m.hang) m.hang = hang;
    }
  };
  nap(r1?.ungVien);
  nap(r2?.ungVien);
  nap(r3?.ungVien);
  return [...map.values()]
    .map((m) => {
      let diemKenh = 0;
      for (const [kenh, hang] of m.hangTheoKenh.entries()) {
        diemKenh += (trongSo[kenh] || 12) / (hang + 0.5);
      }
      const chiLoaiTru = m.kenh.length === 1 && m.kenh[0] === 'K_LOAI_TRU_DO_THI';
      const daDang = chiLoaiTru ? 2 : m.kenh.length * 14;
      const thuHang = chiLoaiTru ? 2 : 18 / (m.hang + 0.5);
      const hatGiong = m.coHatGiongChinh ? 12 : 0;
      const diem = Math.round((diemKenh + daDang + thuHang + hatGiong) * 100) / 100;
      return { ma4: m.ma4, kenh: m.kenh, diem, hang: m.hang };
    })
    .sort((a, b) => (b.diem - a.diem) || (a.hang - b.hang) || a.ma4.localeCompare(b.ma4))
    .slice(0, gioiHan);
}

export const SCHEMA_D1_SO_BONG_SQL = [
  'CREATE TABLE IF NOT EXISTS so_bong_5_dao (',
  '  id INTEGER PRIMARY KEY AUTOINCREMENT,',
  '  thoi_diem TEXT NOT NULL,',
  '  pathname TEXT NOT NULL,',
  '  ban_du_lieu TEXT NOT NULL,',
  '  ket_qua_doi_chung TEXT NOT NULL,',
  '  ma_hs_origin TEXT,',
  '  ban_ghi_json TEXT NOT NULL',
  ');',
].join('\n') + '\n';

function cheThongTinPii(s) {
  return String(s ?? '')
    .replace(/\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}(?::\d+)?\b/g, '[IP_NOI_BO]')
    .replace(/(?:\+84|\b0)(?:[35789][\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3}|2\d[\s.-]?\d{3,4}[\s.-]?\d{4})\b/g, '[DA_CHE_SDT]')
    .replace(/[A-Z0-9._\x25+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[DA_CHE_EMAIL]')
    .replace(/(?:(?:\bmst\b|mã\s*số\s*thuế)\s*[:=-]?\s*\d{10}(?:-\d{3})?|\b\d{10}-\d{3}\b)/giu, '[DA_CHE_MST]')
    .replace(/\b\d{11,12}\b/g, '[DA_CHE_SO_TK]');
}

const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const chuanFactsVao = (v) => (laObj(v) || Array.isArray(v) ? v : null);
const chuanEvidenceVao = (body) => (body?.evidence !== undefined && body.evidence !== null ? body.evidence : null);

function chuanHoaAnToanKhoaDem(node, { depth = 0, maxDepth = 4, maxItems = 40, seen = new WeakSet() } = {}) {
  if (node === null || typeof node !== 'object') {
    if (typeof node === 'string' && node.length > 2000) return node.slice(0, 2000);
    if (typeof node === 'bigint') return String(node);
    return node;
  }
  if (seen.has(node)) return '[CIRCULAR]';
  if (depth >= maxDepth) return Array.isArray(node) ? '[MAX_DEPTH_ARR]' : '[MAX_DEPTH_OBJ]';
  seen.add(node);
  if (Array.isArray(node)) {
    const n = Math.min(node.length, maxItems);
    const out = [];
    for (let i = 0; i < n; i += 1) {
      out.push(chuanHoaAnToanKhoaDem(node[i], { depth: depth + 1, maxDepth, maxItems, seen }));
    }
    if (node.length > maxItems) out.push(`[TRUNCATED:${node.length}]`);
    seen.delete(node);
    return out;
  }
  const keys = Object.keys(node);
  const n = Math.min(keys.length, maxItems);
  const out = {};
  for (let i = 0; i < n; i += 1) {
    const k = keys[i];
    out[k] = chuanHoaAnToanKhoaDem(node[k], { depth: depth + 1, maxDepth, maxItems, seen });
  }
  if (keys.length > maxItems) out.__truncatedKeys = keys.length;
  seen.delete(node);
  return out;
}

function tuanTuHoaAnToanKhoaDem(val) {
  return JSON.stringify(chuanHoaAnToanKhoaDem(val));
}

async function chayChuoi5Dao({
  ten,
  maHs = null,
  k = 3,
  thuocTinh = null,
  attributes = null,
  evidence = null,
  facts = null,
  thuocTinhDaXacMinh = null,
  origin = null,
  nowMs = null,
  banDuLieu,
  goiBanSao,
}) {
  const thuocTinhSach = laObj(thuocTinh) ? thuocTinh : null;
  const attributesSach = laObj(attributes) ? attributes : null;
  const evidenceSach = (evidence !== undefined && evidence !== null) ? evidence : null;
  const factsSach = chuanFactsVao(facts);
  const xacMinhSach = laObj(thuocTinhDaXacMinh) ? thuocTinhDaXacMinh : null;
  const dauVaoBuoc0 = {
    ten,
    ...(thuocTinhSach ? { thuocTinh: thuocTinhSach } : {}),
    ...(attributesSach ? { attributes: attributesSach } : {}),
    ...(evidenceSach !== null ? { evidence: evidenceSach } : {}),
    ...(factsSach ? { facts: factsSach } : {}),
    ...(xacMinhSach ? { thuocTinhDaXacMinh: xacMinhSach } : {}),
  };
  const vet = [];
  const r1 = await goiDaoVoiDuPhong({
    daoId: 'dao_1_buoc0',
    capTaiKhoan: SO_DO_5_DAO.dao_1_buoc0,
    khoaBam: `${banDuLieu}:d1:${ten}`,
    pathDuong: '/buoc0',
    body: dauVaoBuoc0,
    goiBanSao,
  });
  vet.push({ dao: 'dao_1_buoc0', tk: r1.tk, chuyenBan: r1.chuyenBan, ok: r1.ok });

  if (r1.ok && r1.kq?.cuaTatTrung && r1.kq?.maHs) {
    return {
      ok: true,
      coLoiDao: false,
      out: {
        ok: true,
        banDuLieu,
        trangThai: 'TRUNG_CUA_TAT',
        maHs: r1.kq.maHs,
        ungVien4So: [{ ma4: String(r1.kq.maHs).slice(0, 4), kenh: ['CUA_TAT_TDC'] }],
        tuDem: false,
        vet,
      },
    };
  }

  const dsTruyVan = taoDanhSachTruyVan5Dao(
    ten,
    r1.ok ? r1.kq?.cauTruyVanCuaA : null,
    r1.ok ? r1.kq?.cauTruyVanPhu : null,
  );
  const [r2, r3] = await Promise.all([
    goiDaoVoiDuPhong({
      daoId: 'dao_2_chi_muc',
      capTaiKhoan: SO_DO_5_DAO.dao_2_chi_muc,
      khoaBam: `${banDuLieu}:d2:${ten}`,
      pathDuong: '/chi-muc',
      body: { dsTruyVan },
      goiBanSao,
    }),
    goiDaoVoiDuPhong({
      daoId: 'dao_3_do_thi',
      capTaiKhoan: SO_DO_5_DAO.dao_3_do_thi,
      khoaBam: `${banDuLieu}:d3:${ten}`,
      pathDuong: '/do-thi',
      body: { dsTruyVan },
      goiBanSao,
    }),
  ]);
  vet.push({ dao: 'dao_2_chi_muc', tk: r2.tk, chuyenBan: r2.chuyenBan, ok: r2.ok });
  vet.push({ dao: 'dao_3_do_thi', tk: r3.tk, chuyenBan: r3.chuyenBan, ok: r3.ok });

  const ungVien4So = hopNhatUngVien({ r1: r1.kq, r2: r2.kq, r3: r3.kq, gioiHan: 18 });
  const topNhom4 = ungVien4So.slice(0, k).map((x) => x.ma4);

  const sau = [
    goiDaoVoiDuPhong({
      daoId: 'dao_4_goi_bac',
      capTaiKhoan: SO_DO_5_DAO.dao_4_goi_bac,
      khoaBam: `${banDuLieu}:d4:${topNhom4.join(',')}`,
      pathDuong: '/goi',
      body: { dsNhom4: topNhom4 },
      goiBanSao,
    }),
  ];
  if (maHs) {
    const effOrigin = origin ? String(origin).trim().toUpperCase() : null;
    const effNowMs = (nowMs !== null && nowMs !== undefined && Number.isFinite(Number(nowMs)))
      ? Number(nowMs)
      : null;
    sau.push(
      goiDaoVoiDuPhong({
        daoId: 'dao_5_thue_chinh_sach',
        capTaiKhoan: SO_DO_5_DAO.dao_5_thue_chinh_sach,
        khoaBam: `${banDuLieu}:d5:${maHs}`,
        pathDuong: '/thue',
        body: {
          maHs,
          ...(effOrigin ? { origin: effOrigin } : {}),
          ...(effNowMs !== null ? { nowMs: effNowMs } : {}),
        },
        goiBanSao,
      }),
    );
  }
  const [r4, r5] = await Promise.all(sau);
  vet.push({ dao: 'dao_4_goi_bac', tk: r4.tk, chuyenBan: r4.chuyenBan, ok: r4.ok });
  if (r5) vet.push({ dao: 'dao_5_thue_chinh_sach', tk: r5.tk, chuyenBan: r5.chuyenBan, ok: r5.ok });

  const coLoiDao = vet.some((v) => !v.ok);
  const hongTimKiem = (!r2.ok && !r3.ok) || (!r1.ok && !r2.ok && !r3.ok);
  if (hongTimKiem || !r4?.ok || (r5 && !r5.ok)) {
    return {
      ok: false,
      coLoiDao: true,
      out: {
        ok: false,
        banDuLieu,
        trangThai: 'LOI_DAO_UPSTREAM',
        loi: 'Khong du phan hoi tu cac dao Cloudflare',
        ungVien4So,
        vet,
      },
    };
  }

  return {
    ok: true,
    coLoiDao,
    out: {
      ok: true,
      banDuLieu,
      trangThai: 'DU_5_DAO',
      ungVien4So,
      goiLuat: r4?.ok ? (r4.kq?.goiLuat || []) : [],
      thue: r5?.ok ? (r5.kq?.thue || null) : null,
      tuDem: false,
      vet,
    },
  };
}

function dinhTuyenOriginUrl(url, env) {
  const originRaw = String(env?.ORIGIN_120_URL || '').trim();
  if (!originRaw) return { ok: false, loi: 'Chua cau hinh ORIGIN_120_URL tren Cua Tong' };
  const target = new URL(`${url.pathname}${url.search}`, originRaw);
  const choPhepHttp = String(env?.__CHO_PHEP_HTTP_NOI_BO || '') === '1';
  if (target.protocol !== 'https:' && !choPhepHttp) {
    return { ok: false, loi: 'ORIGIN_120_URL bat buoc dung giao thuc https' };
  }
  return { ok: true, target };
}

async function chuyenTiepVeOrigin120(request, url, env, quyetDinh, extraHeaders = {}, bodyDaDoc = null) {
  const originInfo = dinhTuyenOriginUrl(url, env);
  if (!originInfo.ok) {
    return phanHoiJson({ ok: false, loi: originInfo.loi, tang: quyetDinh.tang }, { status: 503 });
  }
  const reqHeaders = new Headers(request.headers);
  for (const [k, v] of Object.entries(extraHeaders || {})) {
    if (v != null && String(v) !== '') reqHeaders.set(k, String(v));
  }
  const fetcher = typeof env?.__FETCH_ORIGIN === 'function'
    ? env.__FETCH_ORIGIN
    : (typeof env?.__FETCH === 'function' ? env.__FETCH : fetch);

  const init = {
    method: request.method,
    headers: reqHeaders,
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = bodyDaDoc !== null ? bodyDaDoc : request.body;
  }

  const upstream = await fetcher(originInfo.target.toString(), init);
  const respHeaders = new Headers(upstream.headers);
  respHeaders.set('x-oz-cf-che-do', quyetDinh.cheDo);

  const originCc = String(respHeaders.get('cache-control') || '');
  const originCamDemCongKhai = /\b(?:no-store|no-cache|private)\b/i.test(originCc);

  if (quyetDinh.tang === 'NOI_BO_120_RIENG_TU' || upstream.status >= 400) {
    respHeaders.set('cache-control', quyetDinh.tang === 'NOI_BO_120_RIENG_TU' ? 'private, no-store' : 'no-store');
    respHeaders.delete('cache-tag');
    respHeaders.delete('etag');
    respHeaders.set('vary', 'Authorization, Origin');
  } else if (originCamDemCongKhai) {
    respHeaders.delete('cache-tag');
    respHeaders.delete('etag');
  } else if (quyetDinh.hanhDong === 'BIEN_DEM_CONG_KHAI' && upstream.status === 200) {
    respHeaders.set('access-control-allow-origin', '*');
    respHeaders.delete('vary');
    if (!/\bpublic\b/i.test(originCc) && quyetDinh.cacheControl) {
      respHeaders.set('cache-control', quyetDinh.cacheControl);
    }
    if (!respHeaders.get('cache-tag') && quyetDinh.cacheTag) {
      respHeaders.set('cache-tag', quyetDinh.cacheTag);
    }
    respHeaders.set('x-oz-cf-tang', 'CF_TRUC_TIEP');
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders,
  });
}

async function xuLyTuyenCongKhaiBien({ request, url, env, ctx, banDuLieu, goiBanSao }) {
  const nowMs = Number.isFinite(Number(env?.__NOW_MS)) ? Number(env.__NOW_MS) : Date.now();
  const quyetDinh = phanTuyenBien5Dao({
    method: request.method,
    pathname: url.pathname,
    search: url.search,
    headers: request.headers,
    cheDoChuyenTai: env?.CHE_DO_CHUYEN_TAI,
    batTimKiemBien: String(env?.BAT_TIM_KIEM_BIEN || '') === '1',
    nowMs,
  });

  if (request.method === 'OPTIONS') {
    if (quyetDinh.cheDo === 'TAT' || quyetDinh.tang === 'NOI_BO_120_RIENG_TU') {
      return chuyenTiepVeOrigin120(request, url, env, quyetDinh);
    }
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, HEAD, POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type',
        'cache-control': 'no-store',
        'x-oz-cf-che-do': quyetDinh.cheDo,
      },
    });
  }

  if (quyetDinh.hanhDong === 'PHUC_VU_5_DAO_CO_DU_PHONG_120') {
    const q = String(url.searchParams.get('q') || '').trim();
    if (q.length < 2) {
      return phanHoiJson({ ok: false, loi: 'Thieu tham so q >= 2 ky tu' }, { status: 400 });
    }
    const k = Math.max(1, Math.min(5, Number(url.searchParams.get('k')) || 3));
    const maHs = url.searchParams.get('maHs') ? String(url.searchParams.get('maHs')).trim() : null;
    const origin = url.searchParams.get('origin') || url.searchParams.get('xuatXu') || null;
    try {
      const kq = await chayChuoi5Dao({ ten: q, maHs, k, origin, nowMs, banDuLieu, goiBanSao });
      if (kq.ok) {
        return phanHoiJson({
          ok: true,
          nguon: 'cf-5-dao',
          banDuLieu,
          trangThai: kq.out.trangThai,
          query: q,
          maHs: kq.out.maHs || null,
          ungVien4So: kq.out.ungVien4So || [],
          goiLuat: kq.out.goiLuat || [],
          thue: kq.out.thue || null,
          vet: kq.out.vet || [],
        }, {
          status: 200,
          cacheControl: 'no-store',
          headers: {
            'access-control-allow-origin': '*',
            'x-oz-cf-tang': 'CF_5_DAO_SONG_SONG',
            'x-oz-cf-che-do': quyetDinh.cheDo,
          },
        });
      }
    } catch {
      // Fail-open ve origin .120 phia duoi
    }
    if (String(env?.ORIGIN_120_URL || '').trim()) {
      return chuyenTiepVeOrigin120(request, url, env, quyetDinh, { 'x-oz-cf-fail-open': '1' });
    }
    return phanHoiJson({ ok: false, loi: 'Khong du phan hoi tu cac dao Cloudflare' }, { status: 502 });
  }

  let bodyText = null;
  let bodyJson = null;
  if (request.method === 'POST' && (
    quyetDinh.hanhDong === 'CHUYEN_TIEP_120_KEM_BONG_5_DAO'
    || quyetDinh.hanhDong === 'TIEN_LOC_5_DAO_ROI_CHUYEN_120'
  )) {
    try {
      bodyText = await request.clone().text();
      bodyJson = bodyText ? JSON.parse(bodyText) : {};
    } catch {
      bodyJson = null;
    }
  }

  const tenTruyVan = String(
    bodyJson?.description
      || bodyJson?.productName
      || bodyJson?.ten
      || bodyJson?.tenHang
      || bodyJson?.name
      || bodyJson?.titleVi
      || url.searchParams.get('q')
      || '',
  ).trim();

  if (quyetDinh.hanhDong === 'TIEN_LOC_5_DAO_ROI_CHUYEN_120') {
    const extra = { 'x-oz-cf-ban-du-lieu': banDuLieu };
    if (tenTruyVan.length >= 2) {
      try {
        const kq = await chayChuoi5Dao({
          ten: tenTruyVan,
          k: 5,
          thuocTinh: laObj(bodyJson?.thuocTinh) ? bodyJson.thuocTinh : null,
          attributes: laObj(bodyJson?.attributes) ? bodyJson.attributes : null,
          evidence: chuanEvidenceVao(bodyJson),
          facts: chuanFactsVao(bodyJson?.facts),
          thuocTinhDaXacMinh: laObj(bodyJson?.thuocTinhDaXacMinh) ? bodyJson.thuocTinhDaXacMinh : null,
          banDuLieu,
          goiBanSao,
        });
        if (kq.ok) {
          const top5 = (kq.out.ungVien4So || []).slice(0, 5).map((x) => x.ma4).filter(Boolean);
          if (top5.length) extra['x-oz-cf-ung-vien-4so'] = top5.join(',');
          if (kq.out.maHs) extra['x-oz-cf-cua-tat-ma-hs'] = String(kq.out.maHs);
        }
      } catch {
        // Fail-open ve origin .120
      }
    }
    return chuyenTiepVeOrigin120(request, url, env, quyetDinh, extra, bodyText);
  }

  if (quyetDinh.hanhDong === 'CHUYEN_TIEP_120_KEM_BONG_5_DAO') {
    const res = await chuyenTiepVeOrigin120(request, url, env, quyetDinh, {}, bodyText);
    if (tenTruyVan.length >= 2) {
      const resBong = res.clone();
      const tacVuBong = (async () => {
        try {
          const [kq, originJson] = await Promise.all([
            chayChuoi5Dao({
              ten: tenTruyVan,
              k: 3,
              thuocTinh: laObj(bodyJson?.thuocTinh) ? bodyJson.thuocTinh : null,
              attributes: laObj(bodyJson?.attributes) ? bodyJson.attributes : null,
              evidence: chuanEvidenceVao(bodyJson),
              facts: chuanFactsVao(bodyJson?.facts),
              thuocTinhDaXacMinh: laObj(bodyJson?.thuocTinhDaXacMinh) ? bodyJson.thuocTinhDaXacMinh : null,
              banDuLieu,
              goiBanSao,
            }),
            resBong.json().catch(() => null),
          ]);
          const dsUngVien = kq.out?.ungVien4So || [];
          const top5 = dsUngVien.slice(0, 5).map((x) => x.ma4);
          const tatCaMa4 = new Set(dsUngVien.map((x) => x.ma4).filter(Boolean));
          const rawOriginHs = originJson?.results?.[0]?.hs
            || originJson?.suggestions?.[0]?.hsCode
            || originJson?.maChot
            || null;
          const maHsOriginDigits = String(rawOriginHs ?? '').replace(/\D/g, '');
          const maHsOrigin = maHsOriginDigits.length >= 4 ? maHsOriginDigits : null;
          const ma4Origin = maHsOrigin ? maHsOrigin.slice(0, 4) : null;

          let ketQuaDoiChung = 'CHUA_CO_DAP_AN_ORIGIN';
          if (ma4Origin && /^\d{4}$/.test(ma4Origin)) {
            if (top5.includes(ma4Origin)) ketQuaDoiChung = 'KHOP_NHOM_4';
            else if (!tatCaMa4.has(ma4Origin)) ketQuaDoiChung = 'SAI_LECH_RO';
          }

          const banGhi = {
            thoiDiem: new Date(nowMs).toISOString(),
            pathname: url.pathname,
            banDuLieu,
            tenHang: cheThongTinPii(tenTruyVan),
            ok: kq.ok,
            trangThai: kq.out?.trangThai || null,
            maHs: kq.out?.maHs || null,
            top5,
            maHsOrigin,
            ma4Origin,
            ketQuaDoiChung,
          };

          if (env?.__SO_BONG_5_DAO && typeof env.__SO_BONG_5_DAO.ghi === 'function') {
            await env.__SO_BONG_5_DAO.ghi(banGhi);
          }

          if (env?.SO_BONG_DB && typeof env.SO_BONG_DB.prepare === 'function') {
            await env.SO_BONG_DB.prepare(
              'INSERT INTO so_bong_5_dao (thoi_diem, pathname, ban_du_lieu, ket_qua_doi_chung, ma_hs_origin, ban_ghi_json) VALUES (?, ?, ?, ?, ?, ?)',
            ).bind(
              banGhi.thoiDiem,
              banGhi.pathname,
              banGhi.banDuLieu,
              banGhi.ketQuaDoiChung,
              banGhi.maHsOrigin,
              JSON.stringify(banGhi),
            ).run();
          } else if (env?.SO_BONG_THU_NHAN_URL) {
            const target = new URL(String(env.SO_BONG_THU_NHAN_URL));
            const choPhepHttp = String(env?.__CHO_PHEP_HTTP_NOI_BO || '') === '1';
            if (target.protocol === 'https:' || choPhepHttp) {
              const fetcher = typeof env?.__FETCH === 'function' ? env.__FETCH : fetch;
              const token = String(env?.CUA_BEARER_TOKEN || '').trim();
              await fetcher(target.toString(), {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  ...(token ? { authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify(banGhi),
              });
            }
          }
        } catch {
          // Luong bong tuyet doi khong duoc lam anh huong luot khach
        }
      })();
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(tacVuBong);
      else void tacVuBong;
    }
    return res;
  }

  return chuyenTiepVeOrigin120(request, url, env, quyetDinh, {}, bodyText);
}

const DUONG_TEP_TINH_CONG_KHAI = new Set(['/openapi.json', '/community-data.json', '/llms.txt', '/api-guide.json', '/robots.txt', '/sitemap.xml']);
const DUONG_RPC_CUA_TONG = new Set(['/suc-khoe', '/suc-khoe-5-dao', '/pheu', '/goi-nhom', '/goi', '/thue', '/tra']);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const rawPath = url.pathname || '/';
    const cleanPath = rawPath.length > 1 ? (rawPath.replace(/\/+$/, '') || '/') : '/';
    const banDuLieu = String(env?.BAN_DU_LIEU || 'cf-5-dao@v1');
    const goiBanSao = typeof env?.__GOI_BAN_SAO === 'function' ? env.__GOI_BAN_SAO : macDinhGoiBanSao(env);

    const laDuongRpcCua = DUONG_RPC_CUA_TONG.has(cleanPath);
    const laDuongBienRoRang = cleanPath.startsWith('/api/')
      || cleanPath === '/admin'
      || cleanPath.startsWith('/admin/')
      || DUONG_TEP_TINH_CONG_KHAI.has(cleanPath);
    const coOrigin120 = Boolean(String(env?.ORIGIN_120_URL || '').trim());

    if (!laDuongRpcCua && (laDuongBienRoRang || (coOrigin120 && ['GET', 'HEAD', 'OPTIONS'].includes(request.method)))) {
      return xuLyTuyenCongKhaiBien({ request, url, env, ctx, banDuLieu, goiBanSao });
    }

    const pathname = cleanPath;

    if (request.method === 'GET' && pathname === '/suc-khoe') {
      return phanHoiJson({
        ok: true,
        dichVu: 'oz-hs-cua',
        banDuLieu,
        tamDungPheu: String(env?.TAM_DUNG_PHEU ?? '1') === '1',
        cheDoChuyenTai: chuanCheDoChuyenTai(env?.CHE_DO_CHUYEN_TAI),
        coOrigin120: Boolean(String(env?.ORIGIN_120_URL || '').trim()),
        namDao: SO_DO_5_DAO,
      });
    }

    if (request.method === 'GET' && pathname === '/suc-khoe-5-dao') {
      const daXacThuc = await xacThucBearer(request, env);
      if (!daXacThuc) {
        return phanHoiJson({ ok: false, loi: 'Thieu hoac sai Bearer token' }, { status: 401 });
      }
      const mauKiem = [
        { daoId: 'dao_1_buoc0', pathDuong: '/buoc0', body: { ten: 'máy bơm nước' } },
        { daoId: 'dao_2_chi_muc', pathDuong: '/chi-muc', body: { dsTruyVan: ['máy bơm nước'] } },
        { daoId: 'dao_3_do_thi', pathDuong: '/do-thi', body: { dsTruyVan: ['máy bơm nước'] } },
        { daoId: 'dao_4_goi_bac', pathDuong: '/goi-nhom', body: { n4: '8413' } },
        { daoId: 'dao_5_thue_chinh_sach', pathDuong: '/thue', body: { maHs: '84137099' } },
      ];
      const ketQuaDao = await Promise.all(
        mauKiem.map((m) => goiDaoVoiDuPhong({
          daoId: m.daoId,
          capTaiKhoan: SO_DO_5_DAO[m.daoId],
          khoaBam: `${banDuLieu}:sk:${m.daoId}`,
          pathDuong: m.pathDuong,
          body: m.body,
          goiBanSao,
        })),
      );
      const du5Dao = ketQuaDao.every((r) => r.ok);
      return phanHoiJson({
        ok: du5Dao,
        banDuLieu,
        namDao: ketQuaDao.map((r) => ({
          dao: r.daoId,
          tk: r.tk,
          chuyenBan: r.chuyenBan,
          ok: r.ok,
          ...(r.ok ? {} : { loi: r.loi }),
        })),
      }, { status: du5Dao ? 200 : 502 });
    }

    if (pathname.startsWith('/api/') || pathname === '/admin' || pathname.startsWith('/admin/') || DUONG_TEP_TINH_CONG_KHAI.has(pathname)) {
      return xuLyTuyenCongKhaiBien({ request, url, env, ctx, banDuLieu, goiBanSao });
    }

    if (request.method !== 'POST') {
      return phanHoiJson({ ok: false, loi: 'Phuong thuc khong ho tro' }, { status: 405 });
    }

    const daXacThuc = await xacThucBearer(request, env);
    if (!daXacThuc) {
      return phanHoiJson({ ok: false, loi: 'Thieu hoac sai Bearer token' }, { status: 401 });
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return phanHoiJson({ ok: false, loi: 'Than JSON khong hop le' }, { status: 400 });
    }

    if (pathname === '/pheu' && String(env?.TAM_DUNG_PHEU ?? '1') === '1') {
      return phanHoiJson({
        ok: false,
        loi: 'Duong /pheu tam dung theo BAN-GIAO 09/12; dung /tra 5 dao hoac bat TAM_DUNG_PHEU=0 sau khi nap chi muc moi.',
      }, { status: 410 });
    }

    if (pathname === '/goi-nhom') {
      const r = await goiDaoVoiDuPhong({
        daoId: 'dao_4_goi_bac',
        capTaiKhoan: SO_DO_5_DAO.dao_4_goi_bac,
        khoaBam: `${banDuLieu}:goi-nhom:${body?.n4 || ''}`,
        pathDuong: '/goi-nhom',
        body,
        goiBanSao,
      });
      return phanHoiJson(r.ok ? r.kq : { ok: false, loi: r.loi }, { status: r.ok ? 200 : 502 });
    }

    if (pathname === '/goi') {
      const r = await goiDaoVoiDuPhong({
        daoId: 'dao_4_goi_bac',
        capTaiKhoan: SO_DO_5_DAO.dao_4_goi_bac,
        khoaBam: `${banDuLieu}:goi:${JSON.stringify(body?.khoa || [])}`,
        pathDuong: '/goi',
        body,
        goiBanSao,
      });
      return phanHoiJson(r.ok ? r.kq : { ok: false, loi: r.loi }, { status: r.ok ? 200 : 502 });
    }

    if (pathname === '/thue') {
      const origin = String(body?.origin || body?.xuatXu || '').trim().toUpperCase() || undefined;
      const rawNow = body?.nowMs ?? env?.__NOW_MS;
      const nowMs = (rawNow !== null && rawNow !== undefined && Number.isFinite(Number(rawNow)))
        ? Number(rawNow)
        : undefined;
      const payloadThue = {
        ...body,
        ...(origin ? { origin } : {}),
        ...(nowMs !== undefined ? { nowMs } : {}),
      };
      const r = await goiDaoVoiDuPhong({
        daoId: 'dao_5_thue_chinh_sach',
        capTaiKhoan: SO_DO_5_DAO.dao_5_thue_chinh_sach,
        khoaBam: `${banDuLieu}:thue:${body?.maHs || ''}`,
        pathDuong: '/thue',
        body: payloadThue,
        goiBanSao,
      });
      return phanHoiJson(r.ok ? r.kq : { ok: false, loi: r.loi }, { status: r.ok ? 200 : 502 });
    }

    if (pathname === '/tra' || pathname === '/pheu') {
      const ten = String(body?.ten || '').trim();
      if (ten.length < 2) {
        return phanHoiJson({ ok: false, loi: 'Thieu mo ta ten hang >= 2 ky tu' }, { status: 400 });
      }
      const k = Math.max(1, Math.min(5, Number(body?.k) || 3));
      const maHs = body?.maHs ? String(body.maHs).trim() : null;
      const origin = String(body?.origin || body?.xuatXu || '').trim().toUpperCase() || null;
      const rawNow = body?.nowMs ?? env?.__NOW_MS;
      const nowMs = (rawNow !== null && rawNow !== undefined && Number.isFinite(Number(rawNow)))
        ? Number(rawNow)
        : null;
      const thuocTinhVao = laObj(body?.thuocTinh) ? body.thuocTinh : null;
      const attributesVao = laObj(body?.attributes) ? body.attributes : null;
      const evidenceVao = chuanEvidenceVao(body);
      const factsVao = chuanFactsVao(body?.facts);
      const xacMinhVao = laObj(body?.thuocTinhDaXacMinh) ? body.thuocTinhDaXacMinh : null;
      const dauVetThuocTinh = (thuocTinhVao || attributesVao || evidenceVao !== null || factsVao || xacMinhVao)
        ? tuanTuHoaAnToanKhoaDem({
            t: thuocTinhVao,
            f: factsVao,
            x: xacMinhVao,
            ...(attributesVao ? { a: attributesVao } : {}),
            ...(evidenceVao !== null ? { e: evidenceVao } : {}),
          })
        : '';
      const dauVetThue = (origin || nowMs !== null)
        ? `:${origin || 'CN'}:${nowMs ?? ''}`
        : '';
      const khoaDem = await bamHex(`${banDuLieu}:${pathname}:${ten}:${maHs || ''}:${k}:${dauVetThuocTinh}${dauVetThue}`);
      const demStore = env?.__BO_DEM;
      if (!body?.khongDem && demStore && typeof demStore.get === 'function') {
        const hit = await demStore.get(khoaDem);
        if (hit) return phanHoiJson({ ...hit, tuDem: true, banDuLieu });
      }

      const kq = await chayChuoi5Dao({
        ten,
        maHs,
        k,
        thuocTinh: thuocTinhVao,
        attributes: attributesVao,
        evidence: evidenceVao,
        facts: factsVao,
        thuocTinhDaXacMinh: xacMinhVao,
        origin,
        nowMs,
        banDuLieu,
        goiBanSao,
      });
      if (!kq.ok) {
        return phanHoiJson(kq.out, { status: 502 });
      }
      if (!kq.coLoiDao && demStore && typeof demStore.set === 'function') {
        const p = demStore.set(khoaDem, kq.out);
        if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
        else await p;
      }
      return phanHoiJson(kq.out);
    }

    return phanHoiJson({ ok: false, loi: `Duong dan khong ton tai: ${pathname}` }, { status: 404 });
  },
};
