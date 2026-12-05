import './test-isolate-data.mjs';
// #2701 (ERP qua Cổng OZ, ozplugin#692 G-7):
//  mục 1 — `boQuaCache: true` cho "Áp mã lại": chỉ khoá dịch vụ, chỉ bỏ ĐỌC classify-cache, vẫn GHI kết quả mới;
//          lượt công khai gửi trường này bị bỏ qua lặng lẽ; hình dạng phản hồi không đổi.
//  mục 2 — mã NCC tự khai (supplierHs) hiện trong basis là TÍN HIỆU chưa kiểm (verified:false), không phải căn cứ.
// Không mạng (LLM giả lập), DB = PGlite trong tiến trình.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

process.env.HS_API_TOKEN = 'cache-test-token';
process.env.HS_SERVICE_TOKENS = 'cong-oz:khoa-cong';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
process.env.HS_CLASSIFY_CACHE = 'on';
delete process.env.HS_DATABASE_URL;

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const cc = require('../lib/classify-cache.js');
const { PGlite } = await import('@electric-sql/pglite');
const pgl = new PGlite();
const pglite = {
  async query(sql, params) {
    if (params && params.length) return pgl.query(sql, params);
    const rs = await pgl.exec(sql);
    return rs[rs.length - 1] || { rows: [] };
  },
};
const { chayMigration } = require('../lib/db-migrate.js');
await chayMigration(pglite, { thuMuc: path.join(root, 'db', 'migrations') });
const callsDb = [];
const dbThu = { async query(sql, params) { callsDb.push(String(sql)); return pglite.query(sql, params); } };
cc.ganDbChoTest(dbThu);

// LLM giả: kết quả đổi được giữa các lượt để thấy "Áp mã lại" lấy kết quả MỚI.
let girHienTai = { results: [{ hs: '84717020', confidence: 85, reason: 'lượt 1', gir: null }], missing: [] };
let soLuotLlm = 0;
const llmTier = require('../lib/llm-tier');
llmTier.callLLMJson = async (system) => {
  soLuotLlm += 1;
  if (String(system).includes('mã HS 4 số')) return { json: { headings: ['8471', '8523'] }, provider: 'stub', model: 'stub' };
  if (String(system).includes('DỮ KIỆN HÀNG HÓA')) return { json: { tenHangVi: 'Kẹp giấy', banChat: 'kẹp giấy' }, provider: 'stub', model: 'stub' };
  return { json: girHienTai, provider: 'stub', model: 'stub' };
};
console.error = () => {};
console.warn = () => {};

const handler = require('../api/classify.js');
async function goi(body, { token = 'khoa-cong' } = {}) {
  const res = { _s: 0, _j: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await handler({ method: 'POST', url: '/api/classify', query: {}, headers: { authorization: token ? `Bearer ${token}` : '' }, body }, res);
  return { status: res._s, json: res._j || {} };
}
const BODY = { tenHang: 'Kẹp giấy bấm tài liệu văn phòng', chatLieu: 'thép', congDung: 'kẹp giữ giấy tờ' };
const SQL_DOC = (s) => /SELECT phan_hoi FROM classify_cache/.test(s);
const SQL_GHI = (s) => /INSERT INTO classify_cache/.test(s);
const doi = () => new Promise((r) => setTimeout(r, 50)); // ghiCache gắn vào promise chạy nền

// ── mục 1 ─────────────────────────────────────────────────────────────────────────────────────────────────────
const r1 = await goi(BODY);
await doi();
check('lượt 1 (khoá dịch vụ): cold, kết quả lượt 1', r1.status === 200 && r1.json.cached === undefined && r1.json.results?.[0]?.reason?.includes('lượt 1'), JSON.stringify(r1.json.results?.[0]));
const r2 = await goi(BODY);
check('lượt 2 không cờ: trúng cache (đúng hành vi cũ)', r2.json.cached === true, String(r2.json.cached));

girHienTai = { results: [{ hs: '84717020', confidence: 85, reason: 'lượt 3 mới', gir: null }], missing: [] };
let dbTruoc = callsDb.length; let llmTruoc = soLuotLlm;
const r3 = await goi({ ...BODY, boQuaCache: true });
await doi();
const sql3 = callsDb.slice(dbTruoc);
check('boQuaCache:true (khoá dịch vụ): KHÔNG đọc cache, chạy động cơ, ra kết quả MỚI', r3.status === 200 && r3.json.cached === undefined && soLuotLlm > llmTruoc && !sql3.some(SQL_DOC) && r3.json.results?.[0]?.reason?.includes('lượt 3'), JSON.stringify({ cached: r3.json.cached, doc: sql3.filter(SQL_DOC).length, llm: soLuotLlm - llmTruoc }));
check('boQuaCache:true: vẫn GHI kết quả mới vào cache', sql3.some(SQL_GHI), JSON.stringify(sql3.map((s) => s.slice(0, 30))));
check('boQuaCache:true: hình dạng phản hồi y như lượt cold thường (cùng bộ khoá), không lộ boQuaCache', Object.keys(r3.json).sort().join(',') === Object.keys(r1.json).sort().join(',') && !JSON.stringify(r3.json.attrs || {}).includes('boQuaCache'), JSON.stringify([Object.keys(r1.json).length, Object.keys(r3.json).length]));
llmTruoc = soLuotLlm;
const r4 = await goi(BODY);
check('lượt sau "Áp mã lại" không cờ: trúng dòng cache MỚI (kết quả lượt 3)', r4.json.cached === true && r4.json.results?.[0]?.reason?.includes('lượt 3') && soLuotLlm === llmTruoc, JSON.stringify(r4.json.results?.[0]?.reason));

dbTruoc = callsDb.length;
const rPub = await goi({ ...BODY, boQuaCache: true }, { token: null });
check('lượt CÔNG KHAI gửi boQuaCache: 200, không đụng bảng cache (trường bị bỏ qua lặng lẽ)', rPub.status === 200 && callsDb.length === dbTruoc && rPub.json.cached === undefined, JSON.stringify([rPub.status, callsDb.length - dbTruoc]));
dbTruoc = callsDb.length;
const rSai = await goi({ ...BODY, boQuaCache: 'true' });
check('boQuaCache không phải boolean true ("true") ⇒ như không gửi (trúng cache)', rSai.json.cached === true && callsDb.slice(dbTruoc).some(SQL_DOC));

// ── mục 2 ─────────────────────────────────────────────────────────────────────────────────────────────────────
const el = require('../lib/engine-loop.js');
const nguon = require('fs').readFileSync(path.join(root, 'lib', 'engine-loop.js'), 'utf8');
const dong = nguon.split('\n').filter((l) => /stream: 'NHA_SAN_XUAT'/.test(l));
check('engine-loop: mục basis NHA_SAN_XUAT (NCC tự khai) mang verified:false + nguonLoai NCC_TU_KHAI', dong.length === 1 && /verified: false/.test(dong[0]) && /nguonLoai: 'NCC_TU_KHAI'/.test(dong[0]) && !/verified: true/.test(dong[0]), dong.join('\n').slice(0, 300));
check('engine-loop: lời mục NCC ghi rõ "tự khai … chưa kiểm"', /tự khai/.test(dong[0] || '') && /chưa kiểm/.test(dong[0] || ''));
check('supplierAgree còn xuất (SAME6/DIFF không đổi)', el.supplierAgree('84717020', el.normalizeSupplierHs({ code: '8471702000' })) === 'SAME6');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
