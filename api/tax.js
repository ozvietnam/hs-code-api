const { requireAuthUnlessPublic } = require('../lib/public-access');
const { hasAuthorizationHeader } = require('../lib/auth');
const { publicCacheHeaderDenNuaDemVN } = require('../lib/cache-ttl-vn');
const { setCors, handleOptions } = require('../lib/cors');
// Toàn bộ phần làm giàu nằm trong lib/tax-lookup.js — dùng chung với bản tĩnh
// scripts/build-static.mjs, để hai mặt không bao giờ lệch nhau.
const { buildTaxLookup } = require('../lib/tax-lookup');
const { laThamSoGon } = require('../lib/tax-mapper');

module.exports = function handler(req, res) {
  setCors(res, req, { publicRead: true });
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (requireAuthUnlessPublic(req, res, { endpoint: 'tax' })) return;

  // name/purpose (tuỳ chọn): tên hàng + công dụng để dò cờ chính sách theo tên (CEO 08/10/2026).
  // Nhận cả query lẫn body (ERP có thể gửi JSON); thiếu thì vẫn khớp bằng tên dòng biểu thuế.
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { hs, origin } = req.query;
  // Chỉ đọc compact/gon từ query URL để khóa đệm CDN không bao giờ trộn bản đầy đủ và bản gọn (#3086).
  const gon = laThamSoGon(req.query.compact, req.query.gon);
  const name = String(req.query.name || body.name || '').trim().slice(0, 500) || null;
  const purpose = String(req.query.purpose || body.purpose || '').trim().slice(0, 500) || null;
  const condition = String(req.query.condition || req.query.tinhTrang || body.condition || body.tinhTrang || '').trim().slice(0, 100) || null;
  const coAuth = hasAuthorizationHeader(req);
  if (!hs) {
    res.setHeader('Cache-Control', coAuth ? 'private, no-store' : 'no-store');
    res?.removeHeader?.('Cache-Tag');
    return res.status(400).json({
      error: 'Missing hs parameter',
      example: '/api/tax?hs=39261000',
    });
  }

  const result = buildTaxLookup(hs, { ...(origin ? { origin } : {}), name, purpose, ...(condition ? { condition } : {}), ...(gon ? { gon: true } : {}) });
  if (!result.found) {
    res.setHeader('Cache-Control', coAuth ? 'private, no-store' : 'no-store');
    res?.removeHeader?.('Cache-Tag');
    return res.status(404).json(result);
  }

  // Có Authorization → giữ cứng private, no-store; có name/purpose/condition → phụ thuộc đầu vào riêng, no-store;
  // còn lại lượt khuyết danh công khai → kẹp trần max-age + SWR không vượt qua 00:00:00+07:00 và gắn Cache-Tag nhóm 4 số.
  if (coAuth) {
    res.setHeader('Cache-Control', 'private, no-store');
    res?.removeHeader?.('Cache-Tag');
  } else if (name || purpose || condition) {
    res.setHeader('Cache-Control', 'no-store');
    res?.removeHeader?.('Cache-Tag');
  } else {
    res.setHeader('Cache-Control', publicCacheHeaderDenNuaDemVN(86400, 3600));
    const ma4 = String(result.hsCode || hs || '').replace(/\D/g, '').slice(0, 4);
    res.setHeader('Cache-Tag', ma4.length === 4 ? `hs-public-data, hs-tax, hs-tax-${ma4}` : 'hs-public-data, hs-tax');
  }
  return res.status(200).json(result);
};
