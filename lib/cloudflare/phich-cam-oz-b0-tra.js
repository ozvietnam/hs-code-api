// @tech-radar adapter=lib/cloudflare/phich-cam-oz-b0-tra.js; phuThuoc=CloudflareWorker(oz-b0-tra@0.7.1,POST_/tra,GET_/suc-khoe); chuKy=30d; xemLaiNgay=2027-01-08
'use strict';

/**
 * Phich cam ket noi song song toi Worker buoc 0 tren Cloudflare (oz-b0-tra, ban 0.7.1).
 *
 * Vai tro trong he thong:
 *  - Chay DONG THOI tu t0 cung SearXNG noi bo va MiniMax trong lib/tri-thuc/tra-web-buoc-0.js.
 *  - Khong goi LLM trong kho, khong doc/goi ma HS, khong chua bi mat hay du lieu khach hang (0 PII).
 *  - Fail-open tuyet doi: loi mang, HTTP != 200, JSON hong hoac qua han gio khong bao gio lam hong Buoc 0.
 *  - Loc chat ket qua Wikipedia/Wikidata theo nguong khop ten va chan ma HS trong moi van ban trich.
 */

const { locTenHang, lamSachChuWeb } = require('../dinh-danh-tim-web');
const { urlAnToan, chiChuSo } = require('../xac-minh-nguon');

const URL_OZ_B0_TRA_MAC_DINH = 'https://oz-b0-tra.ceo-9f1.workers.dev';
const HAN_MAC_DINH_MS = 1800;
const LE_TIMEOUT_MS = 150;

const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const laObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const thoatRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function boDau(s) {
  return chuoiSach(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Kiem tra so CAS hop le theo dinh dang XX..XXXXXXX-YY-Z va checksum chuan CAS.
 * @param {string} s
 * @returns {boolean}
 */
function laCasHopLe(s) {
  const m = /^\s*(\d{2,7})-(\d{2})-(\d)\s*$/.exec(String(s || ''));
  if (!m) return false;
  const chuoiSo = `${m[1]}${m[2]}`;
  const checkDigit = Number(m[3]);
  let tong = 0;
  for (let i = 0; i < chuoiSo.length; i += 1) {
    const chuSo = Number(chuoiSo[chuoiSo.length - 1 - i]);
    tong += chuSo * (i + 1);
  }
  return (tong % 10) === checkDigit;
}

/**
 * Rut so CAS hop le dau tien tu dau vao (truong tuong minh hoac chuoi mo ta).
 * @param {object|string} dauVao
 * @returns {string|null}
 */
function rutCasHopLe(dauVao) {
  const obj = laObj(dauVao) ? dauVao : { moTaKhach: dauVao };
  const ungVien = [obj.cas, obj.casNo, obj.casNumber].filter(Boolean);
  for (const c of ungVien) {
    const s = chuoiSach(c);
    if (laCasHopLe(s)) return s;
  }
  const nguonChu = [obj.tenHang, obj.moTaKhach, obj.description].filter(Boolean).join(' ');
  const matches = nguonChu.match(/\b\d{2,7}-\d{2}-\d\b/g) || [];
  for (const m of matches) {
    if (laCasHopLe(m)) return m;
  }
  return null;
}

/**
 * Rut ma vach EAN/UPC/GTIN (8, 12, 13, 14 chu so) tu truong tuong minh hoac cum co nhan ro rang.
 * Khong nhan nham ma HS 8 so hoac so dien thoai khong co nhan.
 * @param {object|string} dauVao
 * @returns {string|null}
 */
function rutMaVachHopLe(dauVao) {
  const obj = laObj(dauVao) ? dauVao : { moTaKhach: dauVao };
  for (const key of ['maVach', 'barcode', 'ean', 'upc', 'gtin']) {
    const raw = chuoiSach(obj[key]);
    if (/^(?:\d{8}|\d{12,14})$/.test(raw)) return raw;
  }
  const nguonChu = [obj.tenHang, obj.moTaKhach, obj.description].filter(Boolean).join(' ');
  const m = /(?:mã\s*vạch|ma\s*vach|barcode|ean|upc|gtin)\s*[:#=-]?\s*(\d{8}|\d{12,14})(?!\d)/iu.exec(nguonChu);
  return m ? m[1] : null;
}

/**
 * Kiem tra ten co phai chi la ma model (vi du "GA22", "KT900") khong co tu ten hang chung.
 * @param {string} ten
 * @param {string} [model]
 * @returns {boolean}
 */
function laChiMaModel(ten, model = '') {
  const s = chuoiSach(ten);
  if (!s) return true;
  const sNorm = chiChuSo(s);
  const mNorm = chiChuSo(model);
  if (mNorm && sNorm === mNorm) return true;
  const tokens = s.split(/\s+/).filter(Boolean);
  // Token co it nhat 2 chu cai lien tiep khong kem chu so duoc tinh la tu mo ta loai hang.
  const coTuMoTa = tokens.some((tk) => {
    const khongDau = boDau(tk);
    if (mNorm && chiChuSo(khongDau) === mNorm) return false;
    return /^[A-Za-z]{2,}$/.test(khongDau) && !/^[A-Z0-9._\-/]+$/.test(tk);
  });
  if (coTuMoTa) return false;
  // Truong hop viet HOA toan bo hoac chu+so ngan (<= 1 token toan chu hoa ngan).
  return tokens.every((tk) => /\d/.test(tk) || /^[A-Z0-9._\-/]{1,12}$/.test(boDau(tk)));
}

/**
 * Loc PII va go token thuong hieu / model khoi ten hang de Worker tra tu dien/Wikipedia dung khai niem chung.
 * @param {string} tenHang
 * @param {string} [thuongHieu]
 * @param {string} [model]
 * @returns {string}
 */
function tachTenHangChungChoCf(tenHang, thuongHieu = '', model = '') {
  let s = locTenHang(chuoiSach(tenHang));
  if (!s) return '';
  for (const tk of [thuongHieu, model]) {
    const clean = chuoiSach(tk);
    if (clean.length < 2) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${thoatRegex(clean)}(?![\\p{L}\\p{N}])`, 'giu');
    const thuGiam = s.replace(re, ' ').replace(/\s+/g, ' ').trim();
    const chiChu = boDau(thuGiam).replace(/[^a-z]/gi, '');
    if (chiChu.length >= 3) {
      s = thuGiam;
    }
  }
  s = s.replace(/(?:^|\s)(?:giá|trị\s*giá|đơn\s*giá|price|amount)\s*$/iu, '').replace(/^[\s,;:.\-–]+|[\s,;:.\-–]+$/g, '').trim();
  if (laChiMaModel(s, model)) return '';
  return s.slice(0, 80);
}

/**
 * Kiem tra moi truong hoac dependency co cau hinh goi oz-b0-tra hay khong.
 * @param {Record<string, string|undefined>} [env]
 * @param {object} [deps]
 * @returns {boolean}
 */
function coCauHinhOzB0Tra(env = process.env, deps = {}) {
  if (String(env?.OZ_B0_TRA_OFF || '').trim() === '1') return false;
  if (typeof deps?.goiOzB0Tra === 'function') return true;
  const rawUrl = chuoiSach(env?.OZ_B0_TRA_URL);
  const key = chuoiSach(env?.OZ_B0_TRA_KEY);
  if (!rawUrl || !key) return false;
  const safe = urlAnToan(rawUrl);
  return Boolean(safe && safe.startsWith('https://'));
}

/**
 * Dung body JSON toi gian (khong PII, khong mo ta tho) cho POST /tra cua oz-b0-tra.
 * @param {object} dauVao
 * @param {{hanMs?: number}} [opts]
 * @returns {object|null}
 */
function dungThanGoiOzB0Tra(dauVao = {}, { hanMs = HAN_MAC_DINH_MS } = {}) {
  const obj = laObj(dauVao) ? dauVao : {};
  const thuongHieu = chuoiSach(obj.thuongHieu || obj.brand || '');
  const model = chuoiSach(obj.model || obj.modelNumber || '');
  const tenGoc = chuoiSach(obj.tenHang || obj.tenBanChatVi || obj.moTaKhach || obj.description || '');
  const tenHang = tachTenHangChungChoCf(tenGoc, thuongHieu, model);
  const tenHangEn = chuoiSach(obj.tenHangEn || obj.nameEn || '').slice(0, 80);
  const tenHangZh = chuoiSach(obj.tenHangZh || obj.nameZh || '').slice(0, 50);
  const cas = rutCasHopLe(obj);
  const maVach = rutMaVachHopLe(obj);

  if (!tenHang && !tenHangEn && !tenHangZh && !cas && !maVach) {
    return null;
  }

  const hanKep = Math.max(300, Math.min(4000, Math.round(Number(hanMs) || HAN_MAC_DINH_MS)));
  return {
    ...(tenHang ? { tenHang } : {}),
    ...(tenHangEn ? { tenHangEn } : {}),
    ...(tenHangZh ? { tenHangZh } : {}),
    ...(cas ? { cas } : {}),
    ...(maVach ? { maVach } : {}),
    hanMs: hanKep,
  };
}

/**
 * Goi Worker oz-b0-tra (POST /tra). Fail-open tuyet doi, khong bao gio lo OZ_B0_TRA_KEY.
 * @param {object} than
 * @param {{env?: Record<string, string|undefined>, hanMs?: number, fetchImpl?: Function, signal?: AbortSignal, goiTrucTiep?: Function}} [opts]
 */
async function goiOzB0Tra(than, opts = {}) {
  const t0 = Date.now();
  if (!laObj(than)) {
    return { ok: false, trangThai: 'loi_dau_vao', lyDo: 'THAN_RONG', ms: 0, tho: [] };
  }
  const env = opts.env || process.env;
  const han = Math.max(300, Math.min(4000, Math.round(Number(opts.hanMs || than.hanMs) || HAN_MAC_DINH_MS)));

  if (typeof opts.goiTrucTiep === 'function') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), han + LE_TIMEOUT_MS);
    const onParentAbort = () => controller.abort();
    if (opts.signal) {
      if (opts.signal.aborted) {
        clearTimeout(timer);
        return { ok: false, trangThai: 'bi_huy', lyDo: 'HUY_BOI_LUONG_CHA', ms: 0, tho: [] };
      }
      opts.signal.addEventListener('abort', onParentAbort, { once: true });
    }
    try {
      const kq = await opts.goiTrucTiep(than, { hanMs: han, signal: controller.signal });
      const ms = Date.now() - t0;
      if (!laObj(kq) || kq.ok === false) {
        return { ok: false, trangThai: 'loi_hoac_qua_gio', lyDo: chuoiSach(kq?.error || kq?.lyDo || 'WORKER_TRA_LOI').slice(0, 60), ms, tho: [] };
      }
      return { ...kq, ok: true, ms: Number.isFinite(kq.ms) ? kq.ms : ms };
    } catch (e) {
      return {
        ok: false,
        trangThai: controller.signal.aborted ? 'qua_gio' : 'loi_hoac_qua_gio',
        lyDo: controller.signal.aborted ? 'QUA_GIO_OZ_B0_TRA' : 'LOI_GOI_TRUC_TIEP',
        ms: Date.now() - t0,
        tho: [],
      };
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onParentAbort);
    }
  }

  const baseUrl = urlAnToan(chuoiSach(env?.OZ_B0_TRA_URL));
  const key = chuoiSach(env?.OZ_B0_TRA_KEY);
  if (!baseUrl || !baseUrl.startsWith('https://') || !key) {
    return { ok: false, trangThai: 'chua_cau_hinh', lyDo: 'THIEU_URL_HOAC_KEY', ms: 0, tho: [] };
  }

  const fetchFn = opts.fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return { ok: false, trangThai: 'thieu_fetch', lyDo: 'KHONG_CO_FETCH', ms: 0, tho: [] };
  }

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/tra`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), han + LE_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  if (opts.signal) {
    if (opts.signal.aborted) {
      clearTimeout(timer);
      return { ok: false, trangThai: 'bi_huy', lyDo: 'HUY_BOI_LUONG_CHA', ms: 0, tho: [] };
    }
    opts.signal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ ...than, hanMs: han }),
      signal: controller.signal,
    });
    const ms = Date.now() - t0;
    if (!res?.ok) {
      return {
        ok: false,
        trangThai: 'loi_http',
        lyDo: `HTTP_${Number(res?.status || 0)}`,
        ms,
        tho: [],
      };
    }
    const json = await res.json();
    if (!laObj(json) || json.ok === false) {
      return {
        ok: false,
        trangThai: 'loi_phan_hoi',
        lyDo: chuoiSach(json?.error || 'PHAN_HOI_KHONG_HOP_LE').slice(0, 60),
        ms,
        tho: [],
      };
    }
    return { ...json, ok: true, ms: Number.isFinite(json.ms) ? json.ms : ms };
  } catch (e) {
    const ms = Date.now() - t0;
    const laAbort = controller.signal.aborted || e?.name === 'AbortError';
    return {
      ok: false,
      trangThai: laAbort ? 'qua_gio' : 'loi_mang',
      lyDo: laAbort ? 'QUA_GIO_OZ_B0_TRA' : 'LOI_KET_NOI_OZ_B0_TRA',
      ms,
      tho: [],
    };
  } finally {
    clearTimeout(timer);
    if (opts.signal) opts.signal.removeEventListener('abort', onParentAbort);
  }
}

/**
 * Kiem tra suc khoe cong khai GET /suc-khoe cua oz-b0-tra tren Cloudflare.
 * @param {{url?: string, timeoutMs?: number, fetchImpl?: Function}} [opts]
 */
async function kiemSucKhoeOzB0Tra({ url = URL_OZ_B0_TRA_MAC_DINH, timeoutMs = 4000, fetchImpl } = {}) {
  const safe = urlAnToan(chuoiSach(url)) || URL_OZ_B0_TRA_MAC_DINH;
  const fetchFn = fetchImpl || globalThis.fetch;
  const t0 = Date.now();
  if (typeof fetchFn !== 'function') {
    return { ok: false, status: 0, ms: 0, lyDo: 'KHONG_CO_FETCH' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(500, Math.min(10000, Number(timeoutMs) || 4000)));
  if (timer.unref) timer.unref();
  try {
    const res = await fetchFn(`${safe.replace(/\/+$/, '')}/suc-khoe`, {
      method: 'GET',
      signal: controller.signal,
    });
    const ms = Date.now() - t0;
    if (!res?.ok) {
      return { ok: false, status: Number(res?.status || 0), ms, lyDo: `HTTP_${Number(res?.status || 0)}` };
    }
    const data = await res.json();
    return {
      ok: Boolean(data?.ok),
      status: Number(res.status),
      ms,
      dichVu: data?.dichVu || null,
      phienBan: data?.phienBan || null,
      tho: Array.isArray(data?.tho) ? data.tho : [],
      endpoint: Array.isArray(data?.endpoint) ? data.endpoint : [],
      coWorkersAI: Boolean(data?.coWorkersAI),
    };
  } catch {
    return { ok: false, status: 0, ms: Date.now() - t0, lyDo: 'LOI_KET_NOI' };
  } finally {
    clearTimeout(timer);
  }
}

function gopDuLieuTho(t) {
  if (!laObj(t)) return {};
  const dl = laObj(t.duLieu) ? t.duLieu : {};
  return { ...t, ...dl };
}

function wikiDatNguongKhop(w, truyVan = {}) {
  const ten = chuoiSach(truyVan.tenHang || truyVan.tenHangEn || truyVan.tenHangZh || '');
  if (!ten) return false;
  const tieuDe = chuoiSach(w.tieuDeTrang || w.tieuDe || w.title || '');
  if (!tieuDe) return false;
  if (w.khopKieu === 'trung_ten' || w.khopKieu === 'chuyen_huong') return true;
  const diemTieuDe = Number(w.khopTieuDe);
  const diemNoiDung = Number(w.khopNoiDung);
  if (Number.isFinite(diemTieuDe) && diemTieuDe >= 0.85) {
    if (w.khopNguocTenViet === true) return true;
    if (Number.isFinite(diemNoiDung) && diemNoiDung >= 0.8) return true;
  }
  // Ca khong tra diem chi tiet (ban cu): chi nhan neu ten chung trum khop tieu de sau bo dau.
  if (w.khopKieu === undefined && w.khopTieuDe === undefined) {
    return boDau(tieuDe).toLowerCase() === boDau(ten).toLowerCase();
  }
  return false;
}

/**
 * Loc tin hieu tho tu Worker oz-b0-tra thanh cac muc co cau truc an toan, da chan nhieu Wiki va tay ma HS.
 * @param {object} phanHoi
 * @param {{truyVan?: object, tayMaHsFn?: Function}} [opts]
 */
function locTinHieuOzB0Tra(phanHoi, { truyVan = {}, tayMaHsFn } = {}) {
  const tay = typeof tayMaHsFn === 'function' ? tayMaHsFn : (s) => lamSachChuWeb(s, 320);
  const ketQuaRong = {
    tinHieuCoCauTruc: [],
    soTrangWikiBiLoc: 0,
    tuVungDaNgu: null,
    thuocTinhHoaHoc: null,
    thoXong: [],
  };
  if (!laObj(phanHoi) || phanHoi.ok === false || !Array.isArray(phanHoi.tho)) {
    return ketQuaRong;
  }

  const tinHieuCoCauTruc = [];
  let soTrangWikiBiLoc = 0;
  const qidWikiHopLe = new Set();
  const tenWikiHopLe = {};
  let tuVungDaNgu = null;
  let thuocTinhHoaHoc = null;
  const thoXong = [];

  for (const thoRaw of phanHoi.tho) {
    if (!laObj(thoRaw) || thoRaw.trangThai !== 'xong') continue;
    const tenTho = String(thoRaw.ten || '').trim();
    thoXong.push(tenTho);
    const w = gopDuLieuTho(thoRaw);

    if (tenTho === 'wiki_vi' || tenTho === 'wiki_en' || tenTho === 'wiki_zh') {
      if (!wikiDatNguongKhop(w, truyVan)) {
        soTrangWikiBiLoc += 1;
        continue;
      }
      if (w.qid) qidWikiHopLe.add(String(w.qid));
      const lang = tenTho.split('_')[1];
      if (w.tieuDeTrang || w.tieuDe || w.title) {
        tenWikiHopLe[lang] = chuoiSach(w.tieuDeTrang || w.tieuDe || w.title);
      }
      const url = urlAnToan(w.url || w.nguon);
      const trichMoDau = tay(lamSachChuWeb(w.trichMoDau || w.doanTrich || w.moTa || '', 260));
      if (url && trichMoDau.length >= 12) {
        tinHieuCoCauTruc.push({
          kenhTho: tenTho,
          url,
          tieuDe: lamSachChuWeb(w.tieuDeTrang || w.tieuDe || '', 120),
          vanBan: trichMoDau,
          loaiTinHieu: 'WEB_SIGNAL',
          chiLaTinHieu: true,
          khongGoiMaHs: true,
        });
      }
      continue;
    }

    if (tenTho === 'dich_ten' || tenTho === 'dich_en') {
      const dichEn = tay(lamSachChuWeb(w.tenEn || w.dich || w.ketQua || '', 80));
      const dichZh = tay(lamSachChuWeb(w.tenZh || '', 50));
      if (dichEn || dichZh) {
        tuVungDaNgu = {
          ...(tuVungDaNgu || {}),
          ...(dichEn ? { tenEnMayDich: dichEn } : {}),
          ...(dichZh ? { tenZhMayDich: dichZh } : {}),
          nguonDich: 'workers_ai',
          doTinCay: 'thap',
        };
      }
      continue;
    }

    if (tenTho === 'wikidata') {
      const qid = chuoiSach(w.qid || '');
      const neoWiki = Boolean(qid && qidWikiHopLe.has(qid));
      const khopChinhXac = w.nguonCau !== 'may_dich' && w.doTinCayCau !== 'thap' && (neoWiki || w.khopNhanChinhXac === true || w.tuWikiHopLe === true);
      if (!qid || !khopChinhXac) continue;
      const manh = [
        w.laMot ? `là ${w.laMot}` : null,
        Array.isArray(w.lopCha) && w.lopCha.length ? `thuộc lớp ${w.lopCha.slice(0, 3).join(', ')}` : (w.lopCha ? `thuộc lớp ${w.lopCha}` : null),
        Array.isArray(w.chatLieu) && w.chatLieu.length ? `chất liệu ${w.chatLieu.join(', ')}` : (w.chatLieu ? `chất liệu ${w.chatLieu}` : null),
        Array.isArray(w.congDung) && w.congDung.length ? `dùng để ${w.congDung.join(', ')}` : (w.congDung ? `dùng để ${w.congDung}` : null),
        w.cachCheTao ? `cách chế tạo ${w.cachCheTao}` : null,
      ].filter(Boolean);
      const vanBan = tay(manh.join('; '));
      const wikidataUrl = urlAnToan(w.url || `https://www.wikidata.org/wiki/${encodeURIComponent(qid)}`);
      tuVungDaNgu = {
        ...(tuVungDaNgu || {}),
        qid,
        ...(w.tenEn ? { tenEn: tay(w.tenEn) } : {}),
        ...(w.tenZh ? { tenZh: tay(w.tenZh) } : {}),
        ...(w.lopCha ? { lopCha: w.lopCha } : {}),
      };
      if (wikidataUrl && vanBan.length >= 8) {
        tinHieuCoCauTruc.push({
          kenhTho: 'wikidata',
          url: wikidataUrl,
          tieuDe: lamSachChuWeb(w.nhan || w.tenEn || qid, 120),
          vanBan,
          loaiTinHieu: 'WEB_SIGNAL',
          chiLaTinHieu: true,
          khongGoiMaHs: true,
        });
      }
      continue;
    }

    if (tenTho === 'pubchem') {
      const cid = w.cid || w.CID;
      if (!cid && !w.tenHoaHocIupac && !w.congThucPhanTu) continue;
      const pubUrl = urlAnToan(w.url || (cid ? `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}` : ''));
      thuocTinhHoaHoc = {
        cid: cid || null,
        casChuan: chuoiSach(w.casChuan || w.cas || ''),
        tenHoaHocIupac: tay(w.tenHoaHocIupac || ''),
        congThucPhanTu: tay(w.congThucPhanTu || ''),
        khoiLuongPhanTu: w.khoiLuongPhanTu || null,
      };
      const moTaChem = tay([
        thuocTinhHoaHoc.tenHoaHocIupac ? `Hóa chất ${thuocTinhHoaHoc.tenHoaHocIupac}` : null,
        thuocTinhHoaHoc.congThucPhanTu ? `công thức ${thuocTinhHoaHoc.congThucPhanTu}` : null,
        thuocTinhHoaHoc.casChuan ? `số CAS ${thuocTinhHoaHoc.casChuan}` : null,
        w.trangThaiVatLy ? chuoiSach(w.trangThaiVatLy) : null,
        w.congDung ? `dùng để ${w.congDung}` : 'nguyên liệu hóa chất',
      ].filter(Boolean).join(', '));
      if (pubUrl && moTaChem.length >= 10) {
        tinHieuCoCauTruc.push({
          kenhTho: 'pubchem',
          url: pubUrl,
          tieuDe: lamSachChuWeb(thuocTinhHoaHoc.tenHoaHocIupac || `PubChem CID ${cid}`, 120),
          vanBan: moTaChem,
          loaiTinHieu: 'WEB_SIGNAL',
          chiLaTinHieu: true,
          khongGoiMaHs: true,
        });
      }
      continue;
    }

    if (tenTho === 'mavach_off' || tenTho === 'mavach_upc') {
      const tenSp = tay(lamSachChuWeb(w.tenSanPham || w.title || w.productName || '', 140));
      const url = urlAnToan(w.url || w.nguon);
      if (url && tenSp.length >= 4) {
        const moTa = tay([tenSp, w.chatLieu ? `chất liệu ${w.chatLieu}` : null, w.congDung ? `dùng để ${w.congDung}` : null].filter(Boolean).join('; '));
        tinHieuCoCauTruc.push({
          kenhTho: tenTho,
          url,
          tieuDe: tenSp,
          vanBan: moTa,
          loaiTinHieu: 'WEB_SIGNAL',
          chiLaTinHieu: true,
          khongGoiMaHs: true,
        });
      }
    }
  }

  if (Object.keys(tenWikiHopLe).length > 0) {
    tuVungDaNgu = { ...(tuVungDaNgu || {}), ...tenWikiHopLe };
  }

  return {
    tinHieuCoCauTruc,
    soTrangWikiBiLoc,
    tuVungDaNgu,
    thuocTinhHoaHoc,
    thoXong,
  };
}

module.exports = {
  URL_OZ_B0_TRA_MAC_DINH,
  HAN_MAC_DINH_MS,
  laCasHopLe,
  rutCasHopLe,
  rutMaVachHopLe,
  laChiMaModel,
  tachTenHangChungChoCf,
  coCauHinhOzB0Tra,
  dungThanGoiOzB0Tra,
  goiOzB0Tra,
  kiemSucKhoeOzB0Tra,
  locTinHieuOzB0Tra,
};
