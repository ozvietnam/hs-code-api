// Test server.js — tiến trình chạy thật trên server riêng (Coolify/Docker). Kiểm: rewrite từ
// routes.json, header file tĩnh, handler API, auth, chặn ../, 404. Cổng ngẫu nhiên,
// ghi vào thư mục tạm (test-isolate-data).
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'server-test-token';
process.env.HS_ACCESS_LOG = '0';
const { createServer, applyRewrite } = require('../server.js');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const rw = applyRewrite(new URL('http://x/api/customs-types/A11?x=1'));
check('rewrite có tham số :code + giữ query', rw?.pathname === '/api/customs-types' && rw.searchParams.get('code') === 'A11' && rw.searchParams.get('x') === '1', rw?.href);
check('không khớp rewrite → null', applyRewrite(new URL('http://x/api/health')) === null);

const server = createServer();
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;
const get = (p, opts) => fetch(base + p, opts);

try {
  const h = await get('/api/health');
  const hj = await h.json();
  // Health tự trả 503 khi "degraded" (CI không có khoá LLM, dữ liệu có thể bị đánh dấu cũ):
  // server chỉ cần chuyển nguyên trạng thái và JSON của handler.
  check('GET /api/health: server chạy handler, giữ mã trạng thái', [200, 503].includes(h.status) && hj.service === 'hs-code-api', `${h.status} ${JSON.stringify(hj).slice(0, 100)}`);

  const llms = await get('/llms.txt');
  check('/llms.txt: file tĩnh + header từ routes.json', llms.status === 200 && /text\/plain/.test(llms.headers.get('content-type')) && llms.headers.get('access-control-allow-origin') === '*');

  const admin = await get('/admin');
  check('/admin → public/admin/index.html', admin.status === 200 && /text\/html/.test(admin.headers.get('content-type')));
  const soDo = await get('/so-do');
  check('/so-do → public/so-do/index.html', soDo.status === 200 && /text\/html/.test(soDo.headers.get('content-type')));

  const prec = await get('/api/precedents?hs=72052100', { headers: { authorization: 'Bearer server-test-token' } });
  const pj = await prec.json();
  check('/api/precedents (rewrite → dataset) trả dữ liệu', prec.status === 200 && pj.hsCode === '72052100', JSON.stringify(pj).slice(0, 120));

  // 09/10/2026: 4 endpoint LLM mở công khai (lib/public-llm.js). Không token + JSON hỏng → handler trả 400, KHÔNG phải 401.
  const noAuth = await get('/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{hỏng' });
  check('POST /api/suggest không token → vào handler (400), không 401', noAuth.status === 400, String(noAuth.status));
  process.env.HS_PUBLIC_LLM = 'false';
  const closed = await get('/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{hỏng' });
  check('HS_PUBLIC_LLM=false → suggest không token lại 401', closed.status === 401, String(closed.status));
  delete process.env.HS_PUBLIC_LLM;

  const bad = await get('/api/suggest', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer server-test-token' }, body: '{hỏng' });
  check('JSON hỏng → handler trả 400', bad.status === 400, String(bad.status));

  const trav = await get('/..%2Fpackage.json');
  check('chặn ../ ra ngoài public/', trav.status === 404, String(trav.status));

  const miss = await get('/api/khong-co');
  check(
    'API không tồn tại → 404, Cache-Control="no-store", không Cache-Tag, không ETag',
    miss.status === 404 &&
      miss.headers.get('cache-control') === 'no-store' &&
      miss.headers.get('cache-tag') === null &&
      miss.headers.get('etag') === null,
    `${miss.status} cc=${miss.headers.get('cache-control')}`,
  );

  // ── Pha 1 Cloudflare (#1830): chặn Cache-Control public trên 4xx/5xx + ETag mạnh / 304 Not Modified ──
  const ETAG_RE = /^"[0-9a-f]{32}"$/;

  for (const [label, pathErr] of [
    ['GET /api/dataset?resource=precedents (400)', '/api/dataset?resource=precedents'],
    ['GET /api/precedents qua rewrite (400)', '/api/precedents'],
  ]) {
    const rErr = await get(pathErr);
    check(
      `${label}: 400, Cache-Control="no-store", không public, không Cache-Tag, không ETag`,
      rErr.status === 400 &&
        rErr.headers.get('cache-control') === 'no-store' &&
        !/public/i.test(rErr.headers.get('cache-control') || '') &&
        rErr.headers.get('cache-tag') === null &&
        rErr.headers.get('etag') === null,
      `${rErr.status} cc=${rErr.headers.get('cache-control')} tag=${rErr.headers.get('cache-tag')} etag=${rErr.headers.get('etag')}`,
    );
  }

  const rErrAuth = await get('/api/dataset?resource=precedents', {
    headers: { authorization: 'Bearer server-test-token' },
  });
  check(
    'GET /api/dataset?resource=precedents có Authorization (400): Cache-Control="private, no-store", không Cache-Tag, không ETag',
    rErrAuth.status === 400 &&
      rErrAuth.headers.get('cache-control') === 'private, no-store' &&
      rErrAuth.headers.get('cache-tag') === null &&
      rErrAuth.headers.get('etag') === null,
    `${rErrAuth.status} cc=${rErrAuth.headers.get('cache-control')}`,
  );

  // GET /api/tax?hs=39261000 khuyết danh: ETag mạnh + 304 Not Modified (khớp chính xác, W/, nhiều thẻ, sai thẻ) + HEAD
  const tax1 = await get('/api/tax?hs=39261000');
  const tax1Buf = Buffer.from(await tax1.arrayBuffer());
  const taxEtag = tax1.headers.get('etag');
  check(
    'GET /api/tax?hs=39261000 khuyết danh: 200, ETag mạnh 32-hex, Cache-Control public, Cache-Tag chứa hs-tax-3926',
    tax1.status === 200 &&
      ETAG_RE.test(taxEtag || '') &&
      String(tax1.headers.get('cache-control') || '').startsWith('public, max-age=') &&
      String(tax1.headers.get('cache-tag') || '').includes('hs-tax-3926') &&
      tax1Buf.length > 1000,
    `${tax1.status} etag=${taxEtag} bytes=${tax1Buf.length}`,
  );

  const tax304 = await get('/api/tax?hs=39261000', { headers: { 'if-none-match': taxEtag } });
  const tax304Buf = Buffer.from(await tax304.arrayBuffer());
  check(
    'GET /api/tax?hs=39261000 kèm If-None-Match khớp → 304 thân rỗng 0 byte, giữ ETag/Cache-Control/Cache-Tag/CORS',
    tax304.status === 304 &&
      tax304Buf.length === 0 &&
      tax304.headers.get('etag') === taxEtag &&
      String(tax304.headers.get('cache-control') || '').startsWith('public, max-age=') &&
      String(tax304.headers.get('cache-tag') || '').includes('hs-tax-3926') &&
      tax304.headers.get('access-control-allow-origin') === '*' &&
      tax304.headers.get('content-type') === null &&
      tax304.headers.get('content-length') === null,
    `${tax304.status} bytes=${tax304Buf.length} etag=${tax304.headers.get('etag')}`,
  );

  const tax304Weak = await get('/api/tax?hs=39261000', { headers: { 'if-none-match': `W/${taxEtag}` } });
  const tax304WeakBuf = Buffer.from(await tax304Weak.arrayBuffer());
  check(
    'GET /api/tax?hs=39261000 kèm If-None-Match tiền tố W/ → 304 thân rỗng 0 byte',
    tax304Weak.status === 304 && tax304WeakBuf.length === 0,
    `${tax304Weak.status} bytes=${tax304WeakBuf.length}`,
  );

  const tax304List = await get('/api/tax?hs=39261000', {
    headers: { 'if-none-match': `"11111111111111111111111111111111", W/${taxEtag}` },
  });
  check(
    'GET /api/tax?hs=39261000 kèm If-None-Match danh sách nhiều thẻ → 304',
    tax304List.status === 304,
    String(tax304List.status),
  );

  const taxMissEtag = await get('/api/tax?hs=39261000', {
    headers: { 'if-none-match': '"00000000000000000000000000000000"' },
  });
  const taxMissJson = await taxMissEtag.json();
  check(
    'GET /api/tax?hs=39261000 kèm If-None-Match không khớp → 200 đủ JSON',
    taxMissEtag.status === 200 && taxMissJson.hsCode === '39261000' && taxMissEtag.headers.get('etag') === taxEtag,
    `${taxMissEtag.status} hs=${taxMissJson.hsCode}`,
  );

  const taxHead = await get('/api/tax?hs=39261000', { method: 'HEAD' });
  const taxHeadBuf = Buffer.from(await taxHead.arrayBuffer());
  check(
    'HEAD /api/tax?hs=39261000 → 200 có cùng ETag, giữ Content-Length, thân rỗng 0 byte',
    taxHead.status === 200 &&
      taxHead.headers.get('etag') === taxEtag &&
      Number(taxHead.headers.get('content-length')) === tax1Buf.length &&
      taxHeadBuf.length === 0,
    `${taxHead.status} etag=${taxHead.headers.get('etag')} cl=${taxHead.headers.get('content-length')} bytes=${taxHeadBuf.length}`,
  );

  // Lượt CÓ Authorization + If-None-Match: * tuyệt đối không có ETag, không trả 304
  const taxAuth = await get('/api/tax?hs=39261000', {
    headers: { authorization: 'Bearer server-test-token', 'if-none-match': '*' },
  });
  const taxAuthJson = await taxAuth.json();
  check(
    'GET /api/tax?hs=39261000 có Authorization + If-None-Match: * → 200 private, no-store, KHÔNG ETag, KHÔNG 304',
    taxAuth.status === 200 &&
      taxAuth.headers.get('cache-control') === 'private, no-store' &&
      taxAuth.headers.get('etag') === null &&
      taxAuth.headers.get('cache-tag') === null &&
      taxAuthJson.hsCode === '39261000',
    `${taxAuth.status} cc=${taxAuth.headers.get('cache-control')} etag=${taxAuth.headers.get('etag')}`,
  );

  // GET /api/gir khuyết danh: 200 + ETag mạnh + Cache-Tag + 304 Not Modified (0 byte thay vì ~99 KB)
  const gir1 = await get('/api/gir');
  const gir1Buf = Buffer.from(await gir1.arrayBuffer());
  const girEtag = gir1.headers.get('etag');
  check(
    'GET /api/gir khuyết danh: 200, Cache-Control public, Cache-Tag="hs-public-data", có ETag mạnh',
    gir1.status === 200 &&
      String(gir1.headers.get('cache-control') || '').startsWith('public, max-age=') &&
      gir1.headers.get('cache-tag') === 'hs-public-data' &&
      ETAG_RE.test(girEtag || '') &&
      gir1Buf.length > 50000,
    `${gir1.status} etag=${girEtag} bytes=${gir1Buf.length}`,
  );

  const gir304 = await get('/api/gir', { headers: { 'if-none-match': girEtag } });
  const gir304Buf = Buffer.from(await gir304.arrayBuffer());
  check(
    'GET /api/gir kèm If-None-Match khớp → 304 thân rỗng 0 byte',
    gir304.status === 304 &&
      gir304Buf.length === 0 &&
      gir304.headers.get('etag') === girEtag &&
      gir304.headers.get('cache-tag') === 'hs-public-data',
    `${gir304.status} bytes=${gir304Buf.length}`,
  );

  // Tệp tĩnh công khai GET /openapi.json: 200 có ETag + 304 thân rỗng 0 byte; có Authorization thì bỏ ETag/304
  const oa1 = await get('/openapi.json');
  const oa1Buf = Buffer.from(await oa1.arrayBuffer());
  const oaEtag = oa1.headers.get('etag');
  check(
    'GET /openapi.json tĩnh công khai: 200, Cache-Control public, có ETag mạnh',
    oa1.status === 200 &&
      /public/i.test(oa1.headers.get('cache-control') || '') &&
      ETAG_RE.test(oaEtag || '') &&
      oa1Buf.length > 50000,
    `${oa1.status} etag=${oaEtag} bytes=${oa1Buf.length}`,
  );

  const oa304 = await get('/openapi.json', { headers: { 'if-none-match': oaEtag } });
  const oa304Buf = Buffer.from(await oa304.arrayBuffer());
  check(
    'GET /openapi.json kèm If-None-Match khớp → 304 thân rỗng 0 byte',
    oa304.status === 304 &&
      oa304Buf.length === 0 &&
      oa304.headers.get('etag') === oaEtag &&
      oa304.headers.get('content-type') === null &&
      oa304.headers.get('content-length') === null,
    `${oa304.status} bytes=${oa304Buf.length}`,
  );

  const oaAuth = await get('/openapi.json', {
    headers: { authorization: 'Bearer server-test-token', 'if-none-match': '*' },
  });
  check(
    'GET /openapi.json có Authorization + If-None-Match: * → 200, KHÔNG ETag, KHÔNG 304',
    oaAuth.status === 200 && oaAuth.headers.get('etag') === null,
    `${oaAuth.status} etag=${oaAuth.headers.get('etag')}`,
  );

  // /admin (không có Cache-Control public) không bị gắn ETag và không trả 304
  const adminInm = await get('/admin', { headers: { 'if-none-match': '*' } });
  check(
    'GET /admin kèm If-None-Match: * → 200, KHÔNG ETag (không đụng trang quản trị)',
    adminInm.status === 200 && adminInm.headers.get('etag') === null,
    `${adminInm.status} etag=${adminInm.headers.get('etag')}`,
  );

  // GET /api/search?q=bom (động no-store): KHÔNG ETag, gửi If-None-Match: * vẫn trả 200
  const srch = await get('/api/search?q=bom', { headers: { 'if-none-match': '*' } });
  check(
    'GET /api/search?q=bom (no-store) kèm If-None-Match: * → 200, KHÔNG ETag, KHÔNG 304',
    srch.status === 200 &&
      srch.headers.get('cache-control') === 'no-store' &&
      srch.headers.get('etag') === null,
    `${srch.status} cc=${srch.headers.get('cache-control')} etag=${srch.headers.get('etag')}`,
  );
} finally {
  server.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
