function allowedOrigins() {
  const raw = process.env.CORS_ORIGINS || '';
  const fromEnv = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (fromEnv.length) return fromEnv;
  return [
    'https://app.uythacnhapkhau.com',
    'https://erp-xnk.vercel.app',
    'http://localhost:3000',
  ];
}

function hasAuthHeader(req) {
  const auth = req?.headers?.authorization;
  return Boolean(auth && String(auth).trim());
}

function preflightRequestsAuth(req) {
  if (String(req?.method || '').toUpperCase() !== 'OPTIONS') return false;
  const acrh = String(req?.headers?.['access-control-request-headers'] || '').toLowerCase();
  return acrh.includes('authorization');
}

function setCors(res, req, { publicRead = false } = {}) {
  const origin = req?.headers?.origin;
  const allowed = allowedOrigins();
  if (publicRead && !hasAuthHeader(req) && !preflightRequestsAuth(req)) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (typeof res.removeHeader === 'function') res.removeHeader('Vary');
  } else if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else {
    res.setHeader('Access-Control-Allow-Origin', allowed[0]);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function handleOptions(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return true;
  }
  return false;
}

module.exports = { setCors, handleOptions, hasAuthHeader };
