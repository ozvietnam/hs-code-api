const fs = require('fs');
const path = require('path');
const { dataPath } = require('./data-paths');
const { isChiaSe, maLuotHienTai } = require('./share-consent');

const LOG_PATH = dataPath('error-log.jsonl');

// Lazy-init Sentry only if SENTRY_DSN env + @sentry/node package available
let _sentryStatus = 'pending'; // 'pending' | 'ready' | 'unavailable'
let _Sentry = null;
function getSentry() {
  if (_sentryStatus !== 'pending') return _Sentry;
  if (!process.env.SENTRY_DSN) { _sentryStatus = 'unavailable'; return null; }
  try {
    _Sentry = require('@sentry/node');
    _Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0.05 });
    _sentryStatus = 'ready';
  } catch {
    _sentryStatus = 'unavailable';
    _Sentry = null;
  }
  return _Sentry;
}

/** Ô chứa chữ của khách: khách không đồng ý chia sẻ thì chỉ giữ độ dài (#261, docs/retention-log.md). */
const O_CHU_KHACH = ['description', 'moTa', 'name', 'q'];

function locNguCanh(context) {
  if (isChiaSe()) {
    const maLuot = maLuotHienTai();
    return maLuot ? { ...context, maLuot } : { ...context };
  }
  const sach = { ...context };
  for (const k of O_CHU_KHACH) if (sach[k] != null) sach[k] = `độ dài ${String(sach[k]).length}`;
  return sach;
}

/**
 * captureError(err, context)
 * Ghi lỗi vào data/error-log.jsonl + Sentry (nếu có SENTRY_DSN).
 * context: { endpoint, description, hsCode, ... } — chữ của khách chỉ được giữ khi khách đồng ý chia sẻ, ở cả hai nơi.
 */
function captureError(err, context = {}) {
  const nguCanh = locNguCanh(context);
  const entry = {
    ts: new Date().toISOString(),
    message: err.message || String(err),
    code: err.code || null,
    caller: err.stack?.split('\n')[1]?.trim() || null,
    ...nguCanh,
  };

  // Structured local log (best-effort on read-only FS)
  try {
    fs.appendFileSync(LOG_PATH, `${JSON.stringify(entry)}\n`);
  } catch { /* read-only FS — skip */ }

  // Console always (visible in docker/coolify logs)
  console.error(`[error-monitor] ${entry.ts} ${entry.code || 'ERR'} ${entry.message}`, context.endpoint ? `(${context.endpoint})` : '');

  // Sentry optional
  const Sentry = getSentry();
  if (Sentry) {
    Sentry.withScope(scope => {
      for (const [k, v] of Object.entries(nguCanh)) scope.setExtra(k, v);
      Sentry.captureException(err);
    });
  }
}

/** Read recent error log entries for admin dashboard. */
function readErrorLog(limit = 50) {
  if (!fs.existsSync(LOG_PATH)) return [];
  const lines = fs.readFileSync(LOG_PATH, 'utf8').split('\n').filter(Boolean);
  const out = [];
  for (const line of lines.slice(-limit * 2)) {
    try { out.push(JSON.parse(line)); } catch { /* skip */ }
  }
  return out.slice(-limit).reverse();
}

module.exports = { captureError, readErrorLog };
