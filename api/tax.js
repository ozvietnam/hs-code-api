const { requireAuthUnlessPublic } = require('../lib/public-access');
const { hasAuthorizationHeader } = require('../lib/auth');
const { publicCacheHeaderDenNuaDemVN } = require('../lib/cache-ttl-vn');
const { setCors, handleOptions } = require('../lib/cors');
// Toàn bộ phần làm giàu nằm trong lib/tax-lookup.js — dùng chung với bản tĩnh
// scripts/build-static.mjs, để hai mặt không bao giờ lệch nhau.
const { traThueChoNguoiDoc } = require('../lib/tax-lookup');
const { laThamSoGon } = require('../lib/tax-mapper');
const { locDauRaKhach, gonThue } = require('../lib/dau-ra-khach');

module.exports = function handler(req, res) {
  setCors(res, req, { publicRead: true });
  if (handleOptions(req, res)) return;
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (requireAuthUnlessPublic(req, res, { endpoint: 'tax' })) return;
  locDauRaKhach(req, res, gonThue);

  // name/purpose (tuỳ chọn): tên hàng + công dụng để dò cờ chính sách theo tên (CEO 08/10/2026).
  // Nhận cả query lẫn body (ERP có thể gửi JSON); thiếu thì vẫn khớp bằng tên dòng biểu thuế.
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { hs, origin } = req.query;
  // Chỉ đọc compact/gon từ query URL để khóa đệm CDN không bao giờ trộn bản đầy đủ và bản gọn (#3086).
  const gon = laThamSoGon(req.query.compact, req.query.gon);
  const name = String(req.query.name || body.name || '').trim().slice(0, 500) || null;
  const purpose = String(req.query.purpose || body.purpose || '').trim().slice(0, 500) || null;
  const condition = String(req.query.condition || req.query.tinhTrang || body.condition || body.tinhTrang || '').trim().slice(0, 100) || null;

  // Tham số hóa chất động (#1475 — HoaChatPolicyEngineV2026: NĐ 24/2026 + NĐ 26/2026).
  const rawCas = req.query.cas ?? body.cas ?? null;
  const cas = Array.isArray(rawCas)
    ? rawCas.slice(0, 50).map((x) => String(x || '').trim().slice(0, 100)).filter(Boolean)
    : (String(rawCas || '').trim().slice(0, 1000) || null);
  let ingredients = null;
  const rawIng = body.ingredients ?? req.query.ingredients ?? null;
  if (Array.isArray(rawIng)) {
    ingredients = rawIng.slice(0, 100);
  } else if (typeof rawIng === 'string' && rawIng.trim().startsWith('[')) {
    try {
      const parsedIng = JSON.parse(rawIng.trim().slice(0, 4000));
      if (Array.isArray(parsedIng)) ingredients = parsedIng.slice(0, 100);
    } catch { /* bỏ qua JSON sai định dạng */ }
  }
  const importPurpose = String(
    req.query.importPurpose || req.query.mucDichNhap || body.importPurpose || body.mucDichNhap || '',
  ).trim().slice(0, 80) || null;
  const rawNetMass = req.query.netMassKg ?? req.query.khoiLuongKg ?? body.netMassKg ?? body.khoiLuongKg;
  const netMassStr = rawNetMass !== undefined && rawNetMass !== null ? String(rawNetMass).trim().replace(',', '.') : '';
  const netMassNum = netMassStr !== '' && /^\d+(?:\.\d+)?$/.test(netMassStr) ? Number(netMassStr) : null;
  const netMassKg = netMassNum !== null && Number.isFinite(netMassNum) ? netMassNum : null;
  const productCategory = String(
    req.query.productCategory || req.query.loaiSanPham || body.productCategory || body.loaiSanPham || '',
  ).trim().slice(0, 80) || null;
  const rawTestNew = req.query.isNewChemicalForTesting ?? body.isNewChemicalForTesting;
  const isNewChemicalForTesting = rawTestNew === true || /^(1|true|on)$/i.test(String(rawTestNew || '').trim());
  const rawMixture = req.query.isMixture ?? body.isMixture;
  const isMixture = typeof rawMixture === 'boolean'
    ? rawMixture
    : (/^(1|true|on)$/i.test(String(rawMixture || '').trim())
      ? true
      : (/^(0|false|off)$/i.test(String(rawMixture || '').trim()) ? false : undefined));
  const hasChemParams = Boolean(
    (Array.isArray(cas) ? cas.length > 0 : cas)
    || (Array.isArray(ingredients) && ingredients.length > 0)
    || importPurpose
    || netMassKg !== null
    || productCategory
    || isNewChemicalForTesting
    || typeof isMixture === 'boolean',
  );
  const coAuth = hasAuthorizationHeader(req);
  if (!hs) {
    res.setHeader('Cache-Control', coAuth ? 'private, no-store' : 'no-store');
    res?.removeHeader?.('Cache-Tag');
    return res.status(400).json({
      error: 'Missing hs parameter',
      example: '/api/tax?hs=39261000',
    });
  }

  const result = traThueChoNguoiDoc(hs, {
    ...(origin ? { origin } : {}),
    name,
    purpose,
    ...(condition ? { condition } : {}),
    ...(gon ? { gon: true } : {}),
    ...(cas ? { cas } : {}),
    ...(ingredients ? { ingredients } : {}),
    ...(importPurpose ? { importPurpose } : {}),
    ...(netMassKg !== null ? { netMassKg } : {}),
    ...(productCategory ? { productCategory } : {}),
    ...(isNewChemicalForTesting ? { isNewChemicalForTesting: true } : {}),
    ...(typeof isMixture === 'boolean' ? { isMixture } : {}),
  });
  if (!result.found) {
    res.setHeader('Cache-Control', coAuth ? 'private, no-store' : 'no-store');
    res?.removeHeader?.('Cache-Tag');
    return res.status(404).json(result);
  }

  // Có Authorization → giữ cứng private, no-store; có name/purpose/condition hoặc tham số hóa chất động → phụ thuộc đầu vào riêng, no-store;
  // còn lại lượt khuyết danh công khai → kẹp trần max-age + SWR không vượt qua 00:00:00+07:00 và gắn Cache-Tag nhóm 4 số.
  if (coAuth) {
    res.setHeader('Cache-Control', 'private, no-store');
    res?.removeHeader?.('Cache-Tag');
  } else if (name || purpose || condition || hasChemParams) {
    res.setHeader('Cache-Control', 'no-store');
    res?.removeHeader?.('Cache-Tag');
  } else {
    res.setHeader('Cache-Control', publicCacheHeaderDenNuaDemVN(86400, 3600));
    const ma4 = String(result.hsCode || hs || '').replace(/\D/g, '').slice(0, 4);
    res.setHeader('Cache-Tag', ma4.length === 4 ? `hs-public-data, hs-tax, hs-tax-${ma4}` : 'hs-public-data, hs-tax');
  }
  return res.status(200).json(result);
};
