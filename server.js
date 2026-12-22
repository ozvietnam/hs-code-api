#!/usr/bin/env node
// server.js — chạy hs-code-api như một tiến trình Node thường (Coolify / Docker / máy nhà),
// (server riêng của Oz; không còn chạy serverless). Không phụ thuộc thư viện ngoài.
//
// Đọc cấu hình định tuyến từ routes.json:
//   - rewrites  : /api/precedents → /api/dataset?resource=precedents, /admin → /admin/index.html…
//   - headers   : Content-Type/Cache-Control/CORS cho /llms.txt, /openapi.json…
//   - public/   : file tĩnh
//   - api/<ten>.js : handler kiểu serverless (req.query, req.body, res.status().json())
// Ghi dữ liệu (feedback, audit, snapshot biểu thuế) đi qua lib/data-paths.js → đặt
// HS_DATA_DIR trỏ vào ổ lưu bền (volume) để không mất khi triển khai lại.
'use strict';

const http = require('http');
const crypto = require('crypto');
const inflight = require('./lib/inflight');
const fs = require('fs');
const path = require('path');

const { doiTuRequest, runWithConsent } = require('./lib/share-consent');
const shareConsent = require('./lib/share-consent');
const consentChiaSe = (req) => doiTuRequest(req).chiaSe;

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const API_DIR = path.join(ROOT, 'api');
const MAX_BODY = 10 * 1024 * 1024;
const TIMEOUT_MS = Number(process.env.HS_REQUEST_TIMEOUT_MS) || 300000; // = maxDuration cũ (300 s)
const DEFAULT_DRAIN_MS = 330000; // 330 s = trần request 300 s + 30 s đệm xả khi SIGTERM (#418, OZV-505)

const routeConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'routes.json'), 'utf8'));

function compileSource(source) {
  const keys = [];
  const pattern = source
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; });
  return { re: new RegExp(`^${pattern}/?$`), keys };
}

const REWRITES = (routeConfig.rewrites || []).map((r) => ({ ...compileSource(r.source), destination: r.destination }));
const HEADERS = (routeConfig.headers || []).map((h) => ({ ...compileSource(h.source), headers: h.headers || [] }));

/** Áp rewrite đầu tiên khớp. Trả URL mới (giữ query gốc nếu đích chưa có) hoặc null. */
function applyRewrite(url) {
  for (const r of REWRITES) {
    const m = url.pathname.match(r.re);
    if (!m) continue;
    let dest = r.destination;
    r.keys.forEach((k, i) => { dest = dest.split(`:${k}`).join(encodeURIComponent(decodeURIComponent(m[i + 1]))); });
    const next = new URL(dest, 'http://local');
    for (const [k, v] of url.searchParams) if (!next.searchParams.has(k)) next.searchParams.set(k, v);
    return next;
  }
  return null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.pdf': 'application/pdf',
};

function coAuthorization(req) {
  const auth = req?.headers?.authorization;
  return Boolean(auth && String(auth).trim());
}

function taoEtagManh(buf) {
  return `"${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32)}"`;
}

/**
 * Đối chiếu tiêu đề If-None-Match theo so sánh yếu RFC 9110 §13.1.2:
 * hỗ trợ '*', danh sách nhiều thẻ phân tách dấu phẩy và tiền tố W/.
 */
function khopIfNoneMatch(headerVal, etag) {
  if (!headerVal || !etag) return false;
  const raw = String(headerVal).trim();
  if (!raw) return false;
  if (raw === '*') return true;
  const target = String(etag).trim().replace(/^W\//, '');
  if (!target) return false;
  for (const token of raw.split(',')) {
    const t = token.trim();
    if (t === '*') return true;
    if (t.replace(/^W\//, '') === target) return true;
  }
  return false;
}

function khoaCacheKhiLoi(res, req) {
  if (res.headersSent || (res.statusCode || 200) < 400) return;
  res.removeHeader('Cache-Tag');
  res.removeHeader('ETag');
  const coAuth = coAuthorization(req);
  const cc = String(res.getHeader('Cache-Control') || '');
  if (!cc || /\bpublic\b/i.test(cc) || !/\bno-store\b/i.test(cc) || (coAuth && !/\bprivate\b/i.test(cc))) {
    res.setHeader('Cache-Control', coAuth ? 'private, no-store' : 'no-store');
  }
}

function duDieuKienEtag(req, res, isHead = false) {
  const m = isHead ? 'HEAD' : String(req?.method || '').toUpperCase();
  if (m !== 'GET' && m !== 'HEAD') return false;
  if ((res.statusCode || 200) !== 200) return false;
  if (coAuthorization(req)) return false;
  return /\bpublic\b/i.test(String(res.getHeader('Cache-Control') || ''));
}

function withHelpers(res, req, opts = {}) {
  const isHead = Boolean(opts.isHead || String(req?.method || '').toUpperCase() === 'HEAD');
  const ensureDrainCloseHeader = () => {
    if (inflight.laDangXa() && !res.headersSent) res.setHeader('Connection', 'close');
  };
  const xuLyEtagVaHead = (bodyBuf) => {
    if (res.headersSent) return false;
    if (duDieuKienEtag(req, res, isHead)) {
      const etag = res.getHeader('ETag') || taoEtagManh(bodyBuf);
      res.setHeader('ETag', etag);
      if (khopIfNoneMatch(req?.headers?.['if-none-match'], etag)) {
        res.statusCode = 304;
        res.removeHeader('Content-Type');
        res.removeHeader('Content-Length');
        res.end();
        return true;
      }
    }
    if (isHead) {
      res.end();
      return true;
    }
    return false;
  };
  res.status = (code) => {
    res.statusCode = code;
    if (Number(code) >= 400) khoaCacheKhiLoi(res, req);
    return res;
  };
  res.json = (obj) => {
    const body = Buffer.from(JSON.stringify(obj), 'utf8');
    if (!res.headersSent) {
      ensureDrainCloseHeader();
      khoaCacheKhiLoi(res, req);
      if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', body.length);
      if (xuLyEtagVaHead(body)) return res;
    }
    res.end(body);
    return res;
  };
  res.send = (x) => {
    if (x && typeof x === 'object' && !Buffer.isBuffer(x)) return res.json(x);
    if (!res.headersSent) {
      ensureDrainCloseHeader();
      khoaCacheKhiLoi(res, req);
      if (x != null) {
        const body = Buffer.isBuffer(x) ? x : Buffer.from(String(x), 'utf8');
        if (!res.getHeader('Content-Length')) res.setHeader('Content-Length', body.length);
        if (xuLyEtagVaHead(body)) return res;
        res.end(body);
        return res;
      }
      if (isHead) {
        res.end();
        return res;
      }
    }
    res.end(x == null ? '' : x);
    return res;
  };
  res.redirect = (a, b) => {
    const [code, loc] = typeof a === 'number' ? [a, b] : [307, a];
    res.statusCode = code;
    ensureDrainCloseHeader();
    res.setHeader('Location', loc);
    res.end();
    return res;
  };
  return res;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(undefined);
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      if (ct.includes('application/json')) {
        try { return resolve(JSON.parse(raw)); } catch { return resolve(raw); } // handler tự báo "Invalid JSON"
      }
      if (ct.includes('application/x-www-form-urlencoded')) return resolve(Object.fromEntries(new URLSearchParams(raw)));
      return resolve(raw);
    });
    req.on('error', reject);
  });
}

const handlerCache = new Map();
function loadHandler(name) {
  if (!/^[A-Za-z0-9_-]+$/.test(name)) return null;
  if (handlerCache.has(name)) return handlerCache.get(name);
  const file = path.join(API_DIR, `${name}.js`);
  const mod = fs.existsSync(file) ? require(file) : null;
  const fn = typeof mod === 'function' ? mod : (mod && typeof mod.default === 'function' ? mod.default : null);
  handlerCache.set(name, fn);
  return fn;
}

/**
 * OZV-505: Nạp sẵn toàn bộ handler trong api/*.js và giải nén trước bảng biểu thuế gốc
 * (lib/tax-lookup -> bieu-chinh.jsonl.gz ~2s) trước khi mở cổng lắng nghe, tránh nghẽn
 * Event Loop ~2,2 giây ở lượt tra thuế đầu tiên ngay sau khi container khởi động lại.
 */
function warmUpHandlers() {
  if (!fs.existsSync(API_DIR)) return [];
  const loaded = [];
  for (const entry of fs.readdirSync(API_DIR).sort()) {
    if (!entry.endsWith('.js')) continue;
    const name = entry.slice(0, -3);
    if (loadHandler(name)) loaded.push(name);
  }
  try {
    const { buildTaxLookup } = require('./lib/tax-lookup');
    buildTaxLookup('72052100');
  } catch { /* bỏ qua nếu môi trường test cô lập thiếu bảng phụ */ }
  // HS_TIM_TRUOC=goi: dựng sẵn cạnh ngang (vài giây) trước khi nhận khách; công tắc khác thì không nạp gì.
  try { if (require('./lib/tim-truoc').batGoi()) require('./lib/do-thi/khoi-phan-biet').lamNong(); } catch (e) { console.warn('[goi-phan-biet] không dựng sẵn được:', e.message); }
  return loaded;
}

/**
 * Lượt định danh hàng đầu tiên (/api/search?che_do=truong_hop, cửa MCP dùng) phải dựng chỉ mục hồ sơ chữ, từ điển, đồ thị dẫn chiếu: khoá
 * tiến trình khoảng 8 giây, dài hơn hai nhịp kiểm sức khoẻ 3 giây của container. Chạy một lượt trước khi mở cổng để khách không gặp.
 * Lỗi hoặc quá hạn thì vẫn mở cổng.
 */
function lamNongTruongHop(hanMs = 30000) {
  let hen;
  const luot = Promise.resolve().then(() => require('./lib/tri-thuc/cac-truong-hop').lapCacTruongHop('thép không gỉ')).then(() => true, (e) => { console.warn('[lam-nong] định danh hàng:', e.message); return false; });
  return Promise.race([luot, new Promise((r) => { hen = setTimeout(() => r(false), hanMs); })]).finally(() => clearTimeout(hen));
}

function applyStaticHeaders(res, pathname) {
  for (const h of HEADERS) if (h.re.test(pathname)) for (const { key, value } of h.headers) res.setHeader(key, value);
}

const staticEtagCache = new Map();

function etagTepTinh(file, stat) {
  const cached = staticEtagCache.get(file);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.etag;
  }
  const etag = taoEtagManh(fs.readFileSync(file));
  staticEtagCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, etag });
  return etag;
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return false; }
  let file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) return false; // chặn ../
  if (!fs.existsSync(file)) return false;
  let stat = fs.statSync(file);
  if (stat.isDirectory()) {
    file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return false;
    stat = fs.statSync(file);
  }
  if (!stat.isFile()) return false;
  res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  applyStaticHeaders(res, pathname);
  res.setHeader('Content-Length', stat.size);
  if (duDieuKienEtag(req, res)) {
    const etag = res.getHeader('ETag') || etagTepTinh(file, stat);
    res.setHeader('ETag', etag);
    if (khopIfNoneMatch(req.headers?.['if-none-match'], etag)) {
      res.statusCode = 304;
      res.removeHeader('Content-Type');
      res.removeHeader('Content-Length');
      res.end();
      return true;
    }
  }
  if (req.method === 'HEAD') { res.end(); return true; }
  fs.createReadStream(file).pipe(res);
  return true;
}

async function handle(req, res) {
  const isHead = req.method === 'HEAD';
  withHelpers(res, req, { isHead });
  let url = new URL(req.url, 'http://local');
  const rewritten = applyRewrite(url);
  if (rewritten) url = rewritten;

  const api = url.pathname.match(/^\/api\/([A-Za-z0-9_-]+)\/?$/);
  if (api) {
    const handler = loadHandler(api[1]);
    if (!handler) return res.status(404).json({ error: 'Not found', path: url.pathname });
    req.query = Object.fromEntries(url.searchParams.entries());
    try {
      req.body = await readBody(req);
    } catch (e) {
      return res.status(e.status || 400).json({ error: e.message });
    }
    if (isHead) req.method = 'GET';
    try {
      return await handler(req, res);
    } finally {
      if (isHead) req.method = 'HEAD';
    }
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(req, res, url.pathname)) return undefined;
  return res.status(404).json({ error: 'Not found', path: url.pathname });
}

function createServer() {
  const server = http.createServer(async (req, res) => {
    const t0 = Date.now();
    const methodGoc = req.method;
    // #418: đếm lượt đang chạy để khi deploy (SIGTERM) chờ xả hết rồi mới thoát; 'close' bắn cả khi xong lẫn khi đứt.
    inflight.vao();
    res.once('close', () => inflight.ra());
    if (inflight.laDangXa() && !res.headersSent) res.setHeader('Connection', 'close');
    if (process.env.HS_ACCESS_LOG !== '0') {
      // #261: khách không đồng ý chia sẻ → log stdout KHÔNG lộ mô tả hàng (che q/moTa/description, giữ độ dài).
      res.on('finish', () => {
        const u = consentChiaSe(req) ? req.url : shareConsent.cheUrl(req.url);
        console.log(`${new Date().toISOString()} ${methodGoc} ${u.slice(0, 160)} ${res.statusCode} ${Date.now() - t0}ms`);
      });
    }
    res.setTimeout(TIMEOUT_MS, () => {
      if (!res.headersSent) withHelpers(res, req).status(504).json({ error: 'Request timeout' });
      else res.destroy();
    });
    try {
      // #261: một điểm thắt duy nhất — mọi handler/hàm ghi log phía dưới đọc được ngữ cảnh qua ALS.
      await runWithConsent(doiTuRequest(req), () => handle(req, res));
    } catch (e) {
      console.error(new Date().toISOString(), 'handler error', methodGoc, req.url, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e);
      if (!res.headersSent) withHelpers(res, req).status(500).json({ error: 'Internal server error' });
      else res.end();
    }
  });
  server.requestTimeout = TIMEOUT_MS + 5000;
  server.headersTimeout = 65000;
  server.keepAliveTimeout = 61000;
  return server;
}

/**
 * #418 + OZV-505: Tắt êm khi nhận SIGTERM/SIGINT:
 * 1. Bật cờ đang xả (`inflight.datDangXa(true)`) NGAY LẬP TỨC → `/api/health` trả 503 `draining`
 *    và mọi phản hồi HTTP gắn `Connection: close` để Cổng OZ / proxy đóng kết nối Keep-Alive.
 * 2. Tuỳ chọn chờ ngắn `preCloseMs` (env `HS_PRE_CLOSE_MS`, mặc định 0) để LB/proxy kịp đọc health 503
 *    trước khi đóng socket lắng nghe.
 * 3. Gọi `server.close()` + `server.closeIdleConnections()` (ngừng nhận kết nối mới, giải phóng keep-alive rảnh).
 * 4. Chờ toàn bộ lượt đang chạy xong tới tối đa `drainMs` (`HS_DRAIN_MS`, mặc định 330000 ms > trần request 300 s).
 */
async function gracefulShutdown(server, opts = {}) {
  const t0 = Date.now();
  const sig = opts.signal || 'SIGTERM';
  const drainMaxMs = Number(opts.drainMs) || Number(process.env.HS_DRAIN_MS) || DEFAULT_DRAIN_MS;
  const preCloseMs = opts.preCloseMs !== undefined ? Number(opts.preCloseMs) : (Number(process.env.HS_PRE_CLOSE_MS) || 0);
  const buocMs = Number(opts.buocMs) || 500;
  const shouldExit = opts.exit !== false;

  inflight.datDangXa(true);
  const dangBanDau = inflight.soDangChay();
  console.log(`${sig} — dừng nhận request mới, chờ ${dangBanDau} lượt đang chạy (tối đa ${drainMaxMs} ms)`);

  if (preCloseMs > 0) {
    await new Promise((r) => setTimeout(r, Math.min(preCloseMs, drainMaxMs)));
  }
  server.close();
  if (typeof server.closeIdleConnections === 'function') server.closeIdleConnections();

  const remainingMs = Math.max(0, drainMaxMs - (Date.now() - t0));
  const r = await inflight.xa({ maxMs: remainingMs, buocMs });
  const tongMs = Date.now() - t0;
  console.log(r.conLai ? `hết giờ xả sau ${tongMs} ms, còn ${r.conLai} lượt bị cắt` : `đã xả hết sau ${tongMs} ms`);
  if (shouldExit) process.exit(0);
  return { conLai: r.conLai, choMs: tongMs, dangBanDau, drainMaxMs, signal: sig };
}

module.exports = { createServer, applyRewrite, warmUpHandlers, lamNongTruongHop, gracefulShutdown, DEFAULT_DRAIN_MS, TIMEOUT_MS };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  warmUpHandlers();
  const server = createServer();
  lamNongTruongHop().then(() => {
    if (dangDung) return;
    server.listen(port, host, () => {
      console.log(`hs-code-api listening on http://${host}:${port} (data write dir: ${process.env.HS_DATA_DIR || 'data/'})`);
    });
  });
  let dangDung = false;
  const stop = (sig) => {
    if (dangDung) return undefined;
    dangDung = true;
    return gracefulShutdown(server, { signal: sig });
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}
