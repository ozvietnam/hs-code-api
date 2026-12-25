import './test-isolate-data.mjs';
import assert from 'node:assert';
import http from 'node:http';
import { timWeb } from '../lib/tim-web.js';
import timWebMiniMaxMod from '../lib/tim-web-minimax.js';
import { b1bApDung } from '../lib/b1b-web.js';

async function runTests() {
  console.log('Running OZV-757 timWeb & b1b integration tests...');

  // 1. Test timWeb with missing env / empty query
  process.env.HS_TIM_KIEM_URL = '';
  const r1 = await timWeb('test query');
  assert.strictEqual(r1, null, 'timWeb should return null if HS_TIM_KIEM_URL is empty');

  // Scenario A: timWeb returns results (nguonWeb: 'nha') — KHÔNG gọi z.ai
  let timWebCalled = 0;
  let webFactsCalled = 0;

  const mockTimWeb = async () => {
    timWebCalled++;
    return [
      { tieuDe: 'Result 1', url: 'https://example.com/1', doanTrich: 'Snippet 1 about product' },
      { tieuDe: 'Result 2', url: 'https://example.com/2', doanTrich: 'Snippet 2 about product' },
    ];
  };

  const mockWebFacts = async () => {
    webFactsCalled++;
    return { cauTraLoi: 'Z.AI fallback answer', nguon: [] };
  };

  process.env.ZAI_WEB_FACTS = 'on';

  const out = {
    status: 'NEED_FACTS',
    nextAction: {
      questions: [{ questionVi: 'Hàng làm bằng gì?' }],
    },
  };

  const daChayLai = [];
  const resA = await b1bApDung({ tenHang: 'Máy sấy' }, out, {
    _timWeb: mockTimWeb,
    _b1bWebFacts: mockWebFacts,
  }, async (a) => {
    daChayLai.push(a.tenHang);
    return { status: 'OK', results: [{ hs: '8419.89.19' }], engine: { phases: {} } };
  });

  assert.strictEqual(timWebCalled, 1, 'timWeb should be called once');
  assert.strictEqual(webFactsCalled, 0, 'webFacts should NOT be called when timWeb returns results');
  assert.ok(resA.webHint, 'webHint should be present');
  assert.strictEqual(resA.webHint.nguonWeb, 'nha', 'nguonWeb should be nha');
  assert.strictEqual(resA.webFactsApplied, true);
  assert.strictEqual(daChayLai.length, 1, 'engine chạy lại đúng 1 lần');

  // Scenario B: timWeb returns null, falls back to webFacts (nguonWeb: 'zai')
  timWebCalled = 0;
  webFactsCalled = 0;

  const mockTimWebNull = async () => {
    timWebCalled++;
    return null;
  };

  const resB = await b1bApDung({ tenHang: 'Máy sấy', brand: 'Acme', model: 'X1' }, out, {
    _timWeb: mockTimWebNull,
    _b1bWebFacts: mockWebFacts,
  }, async () => ({ status: 'NEED_FACTS', results: [] }));

  assert.strictEqual(timWebCalled, 1, 'timWeb chỉ gọi MỘT lần dù có brand/model (QT 14/11)');
  assert.strictEqual(webFactsCalled, 1, 'webFacts should be called as fallback');
  assert.strictEqual(resB.webHint.nguonWeb, 'zai', 'nguonWeb should be zai');

  // Scenario C: không có HS_TIM_KIEM_URL → hành vi cũ (webFacts)
  delete process.env.HS_TIM_KIEM_URL;
  timWebCalled = 0;
  webFactsCalled = 0;
  const resC = await b1bApDung({ tenHang: 'Máy sấy' }, out, {
    _timWeb: async () => { timWebCalled++; return null; },
    _b1bWebFacts: mockWebFacts,
  });
  assert.strictEqual(webFactsCalled, 1);
  assert.ok(resC.webHint);

  // Scenario D: timWeb treo/lỗi → vẫn trả NEED_FACTS + fallback, không ném
  timWebCalled = 0;
  webFactsCalled = 0;
  const resD = await b1bApDung({ tenHang: 'Máy sấy' }, out, {
    _timWeb: async () => { timWebCalled++; throw new Error('searxng down'); },
    _b1bWebFacts: mockWebFacts,
  });
  assert.strictEqual(timWebCalled, 1);
  assert.strictEqual(webFactsCalled, 1);
  assert.strictEqual(resD.webHint.nguonWeb, 'zai');

  delete process.env.ZAI_WEB_FACTS;
  await phanBietTrongVaLoi();
  await mayTimMiniMax();
  console.log('All timWeb tests passed successfully!');
}

/** #3228: "đã tìm mà không có" ([]) khác "máy tìm lỗi" (null). Không truyền phanBietTrong thì null cho cả hai, như trước. */
async function phanBietTrongVaLoi() {
  let traLoi = {};
  const may = http.createServer((_q, r) => { r.statusCode = traLoi.ma ?? 200; r.end(traLoi.chu); });
  await new Promise((r) => { may.listen(0, '127.0.0.1', r); });
  process.env.HS_TIM_KIEM_URL = `http://127.0.0.1:${may.address().port}`;
  try {
    const kq = { title: 'T', url: 'https://a.example/1', content: 'chữ' };
    for (const [ten, chu, moi, cu, ma] of [
      ['rỗng', '{"results":[]}', [], null],
      ['rỗng vì máy con không trả lời', '{"results":[],"unresponsive_engines":[["x","timeout"]]}', null, null],
      ['chỉ có kết quả không kèm đoạn trích', JSON.stringify({ results: [{ ...kq, content: '' }] }), [], null],
      ['có kết quả', JSON.stringify({ results: [kq] }), [{ tieuDe: 'T', url: kq.url, doanTrich: 'chữ' }], [{ tieuDe: 'T', url: kq.url, doanTrich: 'chữ' }]],
      ['không phải JSON', '<html>', null, null],
      ['HTTP 503', '{"results":[]}', null, null, 503],
    ]) {
      traLoi = { chu, ma };
      assert.deepStrictEqual(await timWeb('câu', { phanBietTrong: true }), moi, ten);
      assert.deepStrictEqual(await timWeb('câu'), cu, `${ten} (không truyền phanBietTrong)`);
    }
  } finally { may.close(); delete process.env.HS_TIM_KIEM_URL; }
}

/** Đầu nối máy tìm thứ hai (lib/tim-web-minimax.js): chuẩn hoá kết quả, và null cho mọi kiểu lỗi. */
async function mayTimMiniMax() {
  const { timWebMiniMax } = timWebMiniMaxMod;
  const env = { MINIMAX_API_KEY: 'khoa-thu', MINIMAX_SEARCH_URL: 'https://proxy.example.com/v1/search' };
  const goi = (json, them = {}) => timWebMiniMax('Atlas Copco GA22VSD', { env, ...them, deps: { fetchImpl: async (url, init) => { goi.url = url; goi.init = init; return { ok: true, status: 200, json: async () => json }; } } });
  const muc = (title, link, snippet) => ({ title, link, snippet });
  const kq = await goi({ organic: [muc('1', 'https://www.a.example/1', 'x'), muc('2', 'https://www.a.example/2', 'x'), muc('3 quá mức một miền', 'https://www.a.example/3', 'x'),
    muc('nội bộ', 'http://127.0.0.1:8080/', 'x'), muc('thiếu đoạn', 'https://b.example/', ''), muc('thiếu địa chỉ', '', 'x'), muc('', 'https://b.example/2', 'x'), muc('4', 'https://c.example/', 'x')], base_resp: { status_code: 0 } });
  assert.deepStrictEqual(kq.map((x) => x.url), ['https://www.a.example/1', 'https://www.a.example/2', 'https://c.example/']);
  assert.strictEqual(goi.url, env.MINIMAX_SEARCH_URL);
  assert.strictEqual(goi.init.headers.Authorization, 'Bearer khoa-thu');
  assert.strictEqual(goi.init.body, JSON.stringify({ q: 'Atlas Copco GA22VSD' }));
  assert.deepStrictEqual(await goi({ organic: [] }), [], 'đã tìm mà không có');
  assert.strictEqual(await goi({ base_resp: { status_code: 1004 } }), null, '200 kèm mã lỗi');
  assert.strictEqual(await goi({ organic: [], base_resp: { status_code: 2056 } }), null, 'hết hạn mức');
  assert.strictEqual(await goi({ organic: [] }, { env: {} }), null, 'thiếu khoá');
  const loi = (fetchImpl, them = {}) => timWebMiniMax('câu', { env, ...them, deps: { fetchImpl } });
  assert.strictEqual(await loi(async () => ({ ok: false, status: 429, json: async () => ({ organic: [] }) })), null);
  assert.strictEqual(await loi(async () => { throw new Error('ECONNRESET'); }), null);
  assert.strictEqual(await loi(async () => ({ ok: true, json: async () => { throw new SyntaxError('hỏng'); } })), null);
  let daHuy = false; const t0 = Date.now();
  assert.strictEqual(await loi((_u, init) => new Promise(() => { init.signal.addEventListener('abort', () => { daHuy = true; }); }), { timeoutMs: 80 }), null);
  assert.ok(daHuy && Date.now() - t0 < 1000, 'quá giờ thì huỷ lời gọi và trả null');
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
