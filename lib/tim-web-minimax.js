// @tech-radar adapter=lib/tim-web-minimax.js; phuThuoc=MiniMax-Coding-Plan-Search; chuKy=30d; xemLaiNgay=2027-01-07
'use strict';

/**
 * Dau noi tim kiem web qua MiniMax Coding Plan Search API (#1830). Dung cho Buoc 0 (lib/tri-thuc/noi-dieu-tra.js).
 * Fail-open tuyet doi: thieu khoa, loi mang, non-200, JSON loi hoac qua gio -> tra null.
 * [] la da tim ma khong co. Chan nguon rac la viec cua ben goi (Buoc 0 ghi ly do bo tung trang). Khong ghi cau tim hay khoa API vao log.
 */

const { urlAnToan } = require('./xac-minh-nguon');
const { lamSachChuWeb } = require('./dinh-danh-tim-web');

const ENDPOINT_MAC_DINH = 'https://api.minimax.io/v1/coding_plan/search';
const SO_KET_QUA_MAC_DINH = 5;
const TIMEOUT_MAC_DINH_MS = 2500;

/**
 * Chuan hoa URL dich cho MiniMax Search (cho phep http/https hop le).
 * @param {string} raw
 * @returns {string|null}
 */
function chuanHoaEndpoint(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * Goi MiniMax Coding Plan Search va chuan hoa ket qua ve [{ tieuDe, url, doanTrich }].
 * @param {string} cauHoi
 * @param {{
 *   url?: string,
 *   apiKey?: string,
 *   soKetQua?: number,
 *   timeoutMs?: number,
 *   env?: Record<string, string|undefined>,
 *   fetchImpl?: Function,
 *   deps?: { fetchImpl?: Function }
 * }} [tuyChon]
 * @returns {Promise<Array<{ tieuDe: string, url: string, doanTrich: string }> | null>}
 */
async function timWebMiniMax(cauHoi, tuyChon = {}) {
  const q = String(cauHoi ?? '').replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return null;

  const env = (tuyChon && tuyChon.env) || process.env;
  const apiKey = String(tuyChon.apiKey || env.MINIMAX_API_KEY || '').trim();
  if (!apiKey) return null;

  const endpoint = chuanHoaEndpoint(tuyChon.url || env.MINIMAX_SEARCH_URL || ENDPOINT_MAC_DINH);
  if (!endpoint) return null;

  const soKetQua = Number(tuyChon.soKetQua) > 0
    ? Math.min(20, Math.floor(Number(tuyChon.soKetQua)))
    : SO_KET_QUA_MAC_DINH;
  const timeoutMs = Number(tuyChon.timeoutMs) > 0
    ? Math.floor(Number(tuyChon.timeoutMs))
    : TIMEOUT_MAC_DINH_MS;
  const fetchImpl = (tuyChon.deps && tuyChon.deps.fetchImpl) || tuyChon.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') return null;

  const ngoaiSignal = tuyChon.signal;
  if (ngoaiSignal && ngoaiSignal.aborted) return null;

  const controller = new AbortController();
  const HET_GIO = Symbol('minimax_timeout');
  let timer;
  let onNgoaiAbort;

  try {
    const dongHo = new Promise((resolve) => {
      timer = setTimeout(() => {
        try { controller.abort(); } catch { /* bo qua */ }
        resolve(HET_GIO);
      }, timeoutMs);
      if (ngoaiSignal && typeof ngoaiSignal.addEventListener === 'function') {
        onNgoaiAbort = () => {
          try { controller.abort(); } catch { /* bo qua */ }
          resolve(HET_GIO);
        };
        ngoaiSignal.addEventListener('abort', onNgoaiAbort, { once: true });
      }
    });

    const reqPromise = Promise.resolve()
      .then(() => fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ q }),
        signal: controller.signal,
      }))
      .catch(() => null);

    const res = await Promise.race([reqPromise, dongHo]);
    if (res === HET_GIO || !res || !res.ok) return null;

    const jsonPromise = Promise.resolve()
      .then(() => res.json())
      .catch(() => null);
    const data = await Promise.race([jsonPromise, dongHo]);
    if (data === HET_GIO || !data || typeof data !== 'object') return null;

    if (!Array.isArray(data.organic) || Number(data.base_resp?.status_code)) return null; // 200 kem ma loi, hoac khong co danh sach: chua tim duoc
    const { organic } = data;
    const daCo = new Set();
    const demMien = {};
    const ketQua = [];

    for (const item of organic) {
      if (!item || typeof item !== 'object') continue;
      const url = urlAnToan(item.link || item.url);
      if (!url || daCo.has(url)) continue;

      const tieuDe = lamSachChuWeb(item.title || item.tieuDe, 140);
      const doanTrich = lamSachChuWeb(item.snippet || item.content || item.doanTrich, 320);
      if (!tieuDe || !doanTrich) continue;

      let mien = '';
      try {
        mien = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
      } catch {
        continue;
      }
      demMien[mien] = (demMien[mien] || 0) + 1;
      if (demMien[mien] > 2) continue;

      daCo.add(url);
      ketQua.push({ tieuDe, url, doanTrich });
      if (ketQua.length >= soKetQua) break;
    }

    return ketQua;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (ngoaiSignal && onNgoaiAbort && typeof ngoaiSignal.removeEventListener === 'function') {
      ngoaiSignal.removeEventListener('abort', onNgoaiAbort);
    }
  }
}

module.exports = {
  timWebMiniMax,
  ENDPOINT_MAC_DINH,
};
