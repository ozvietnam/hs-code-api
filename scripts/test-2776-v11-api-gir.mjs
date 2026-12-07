#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Kiểm chứng #2776 V11 — endpoint công khai GET /api/gir trả nguyên văn 6 Quy tắc
 * tổng quát giải thích việc phân loại hàng hóa (GIR, Phụ lục II TT 31/2022/TT-BTC)
 * đọc trực tiếp từ kho luật gốc data/luat-goc/gir.jsonl.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chuanKhoaLuatGir, traNguyenVanGir, DISCLAIMER_VI } = require('../lib/gir.js');
const datasetHandler = require('../api/dataset.js');

let passed = 0;
let failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    console.log('PASS', name);
    passed += 1;
  } else {
    console.log('FAIL', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 300));
    failed += 1;
  }
}

function mkRes() {
  const headers = {};
  return {
    _s: 0,
    _j: null,
    headers,
    setHeader(k, v) {
      headers[k] = v;
    },
    getHeader(k) {
      return headers[k];
    },
    removeHeader(k) {
      delete headers[k];
    },
    status(code) {
      this._s = code;
      return this;
    },
    json(payload) {
      this._j = payload;
      return this;
    },
    end() {
      return this;
    },
  };
}

async function withFakeNow(isoInstant, fn) {
  const targetMs = new Date(isoInstant).getTime();
  const OrigDate = Date;
  const realNow = Date.now;
  globalThis.Date = class extends OrigDate {
    constructor(...args) {
      super(...(args.length ? args : [targetMs]));
    }
    static now() {
      return targetMs;
    }
  };
  try {
    return await fn();
  } finally {
    globalThis.Date = OrigDate;
    Date.now = realNow;
  }
}

// ── 1. Đối chiếu nguyên văn 100% với data/luat-goc/gir.jsonl ────────────────────────────────────
const rawNodes = fs
  .readFileSync(path.join(root, 'data', 'luat-goc', 'gir.jsonl'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => JSON.parse(l));

const all = traNguyenVanGir();
assert(
  'đọc đủ 54 nút = 13 QUY_TAC + 41 CHU_GIAI_CHI_TIET từ data/luat-goc/gir.jsonl',
  rawNodes.length === 54 &&
    all.hopLe === true &&
    all.found === true &&
    all.totalRules === 13 &&
    all.totalItems === 54 &&
    all.rules.length === 13 &&
    all.items.length === 54 &&
    all.items.filter((x) => x.loai === 'QUY_TAC').length === 13 &&
    all.items.filter((x) => x.loai === 'CHU_GIAI_CHI_TIET').length === 41,
  { totalRules: all.totalRules, totalItems: all.totalItems },
);

assert(
  'metadata nguồn đúng TT 31/2022/TT-BTC, bản HS2022, hiệu lực 2022-12-30, kèm disclaimer',
  typeof all.vanBan === 'string' &&
    all.vanBan.includes('31/2022/TT-BTC') &&
    all.ban === 'HS2022' &&
    all.hieuLuc?.tu === '2022-12-30' &&
    all.hieuLuc?.den === null &&
    all.filter?.rule === null &&
    all.filter?.includeExplanatory === true &&
    all.disclaimer === DISCLAIMER_VI,
  { vanBan: all.vanBan, ban: all.ban, hieuLuc: all.hieuLuc, filter: all.filter },
);

const exactMatch =
  all.items.length === rawNodes.length &&
  all.items.every((it, idx) => {
    const raw = rawNodes[idx];
    return (
      it.id === raw.id &&
      it.loai === raw.loai &&
      it.lop === raw.lop &&
      it.cha === raw.cha &&
      it.so === raw.so &&
      it.nguyenVan === raw.nguyenVan &&
      it.trang === raw.nguon?.trang &&
      (it.ghiChu || null) === (raw.ghiChu || null)
    );
  });
assert('mọi nút trong items khớp nguyên văn 100% và đúng thứ tự văn bản gốc gir.jsonl', exactMatch);

const totalAttachedCt = all.rules.reduce((sum, r) => sum + (r.chuGiaiChiTiet?.length || 0), 0);
assert(
  '13 rules gắn đủ toàn bộ 41 chú giải chi tiết đúng cha và bảo toàn ghiChu',
  totalAttachedCt === 41 &&
    all.rules.every((r) => Array.isArray(r.chuGiaiChiTiet) && r.chuGiaiChiTiet.every((ct) => ct.cha === r.id)) &&
    Boolean(all.rules.find((r) => r.id === 'gir:3')?.chuGiaiChiTiet?.find((c) => c.id === 'gir:3:ct:2')?.ghiChu),
  { totalAttachedCt },
);

// ── 2. Chuẩn hoá khóa quy tắc chuanKhoaLuatGir ─────────────────────────────────────────────────
assert(
  'chuanKhoaLuatGir: rỗng/null/undefined trả tatCa=true',
  [null, undefined, '', '   '].every((v) => {
    const p = chuanKhoaLuatGir(v);
    return p.hopLe === true && p.tatCa === true && p.khoa === null && p.nhomSo === null && p.khoan === null;
  }),
);

const validSamples = [
  ['1', '1', '1', null],
  ['2', '2', '2', null],
  ['2a', '2a', '2', 'a'],
  ['2(a)', '2a', '2', 'a'],
  ['2b', '2b', '2', 'b'],
  ['3', '3', '3', null],
  ['3a', '3a', '3', 'a'],
  ['3b', '3b', '3', 'b'],
  ['3c', '3c', '3', 'c'],
  ['3(c)', '3c', '3', 'c'],
  ['GIR 3(c)', '3c', '3', 'c'],
  ['GIR-3c', '3c', '3', 'c'],
  ['gir:3:c', '3c', '3', 'c'],
  ['gir:3', '3', '3', null],
  ['Quy tắc 3(c)', '3c', '3', 'c'],
  ['quy tac 6', '6', '6', null],
  ['4', '4', '4', null],
  ['5', '5', '5', null],
  ['5a', '5a', '5', 'a'],
  ['5b', '5b', '5', 'b'],
  ['6', '6', '6', null],
];
for (const [raw, khoa, nhomSo, khoan] of validSamples) {
  const p = chuanKhoaLuatGir(raw);
  assert(
    `chuanKhoaLuatGir(${JSON.stringify(raw)}) → ${khoa}`,
    p.hopLe === true && p.tatCa === false && p.khoa === khoa && p.nhomSo === nhomSo && p.khoan === khoan,
    p,
  );
}

for (const bad of ['0', '7', '99', '1a', '4a', '6b', 'abc', 'gir:3:ct:1', 'GIR 1+6']) {
  const p = chuanKhoaLuatGir(bad);
  assert(
    `chuanKhoaLuatGir(${JSON.stringify(bad)}) bị từ chối hợp lệ`,
    p.hopLe === false && typeof p.loi === 'string' && p.loi.includes('Tham số rule không hợp lệ'),
    p,
  );
}

// ── 3. Ca thực tế #2776 §8: Quy tắc 3(c) ───────────────────────────────────────────────────────
for (const variant of ['3c', 'GIR 3(c)', 'gir:3:c', 'Quy tắc 3(c)']) {
  const r3c = traNguyenVanGir({ rule: variant });
  const nutCha = r3c.rules.find((r) => r.id === 'gir:3');
  const nut3c = r3c.rules.find((r) => r.id === 'gir:3:c');
  assert(
    `#2776 §8 (${variant}): đúng nguyên văn 3(c), có cha mở đầu gir:3 (laChaMoDau:true) và chú giải gir:3:c:ct:1`,
    r3c.hopLe === true &&
      r3c.filter.rule === '3c' &&
      r3c.totalRules === 2 &&
      r3c.totalItems === 5 &&
      nutCha?.laChaMoDau === true &&
      nutCha?.chuGiaiChiTiet?.map((c) => c.id).join(',') === 'gir:3:ct:1,gir:3:ct:2' &&
      nut3c?.laChaMoDau === undefined &&
      nut3c?.nguyenVan.includes('phân loại vào nhóm cuối cùng theo thứ tự đánh số') &&
      nut3c?.chuGiaiChiTiet?.map((c) => c.id).join(',') === 'gir:3:c:ct:1' &&
      r3c.items.map((x) => x.id).join(',') === 'gir:3,gir:3:c,gir:3:ct:1,gir:3:ct:2,gir:3:c:ct:1',
    { filter: r3c.filter, rules: r3c.rules.map((r) => r.id), items: r3c.items.map((i) => i.id) },
  );
}

// ── 4. Lọc theo quy tắc cha và quy tắc đơn ─────────────────────────────────────────────────────
const r3 = traNguyenVanGir({ rule: '3' });
assert(
  'rule="3": trả đủ gir:3, gir:3:a, gir:3:b, gir:3:c (không laChaMoDau) + 12 chú giải = 16 mục',
  r3.hopLe === true &&
    r3.totalRules === 4 &&
    r3.totalItems === 16 &&
    r3.rules.map((r) => r.id).join(',') === 'gir:3,gir:3:a,gir:3:b,gir:3:c' &&
    r3.rules.every((r) => !r.laChaMoDau),
  { rules: r3.rules.map((r) => r.id), totalItems: r3.totalItems },
);

const r1 = traNguyenVanGir({ rule: '1' });
assert(
  'rule="1": trả gir:1 + 5 chú giải = 6 mục',
  r1.totalRules === 1 && r1.totalItems === 6 && r1.rules[0].id === 'gir:1' && r1.rules[0].chuGiaiChiTiet.length === 5,
);

const r2a = traNguyenVanGir({ rule: '2a' });
assert(
  'rule="2a": trả gir:2 (laChaMoDau) + gir:2:a + 9 chú giải = 11 mục',
  r2a.totalRules === 2 &&
    r2a.totalItems === 11 &&
    r2a.rules[0].id === 'gir:2' &&
    r2a.rules[0].laChaMoDau === true &&
    r2a.rules[1].id === 'gir:2:a' &&
    r2a.rules[1].chuGiaiChiTiet.length === 9,
);

const r5a = traNguyenVanGir({ rule: '5a' });
assert(
  'rule="5a": trả gir:5 (laChaMoDau) + gir:5:a + 3 chú giải = 5 mục',
  r5a.totalRules === 2 &&
    r5a.totalItems === 5 &&
    r5a.rules[0].id === 'gir:5' &&
    r5a.rules[0].laChaMoDau === true &&
    r5a.rules[1].id === 'gir:5:a' &&
    r5a.rules[1].chuGiaiChiTiet.length === 3,
);

const r6 = traNguyenVanGir({ rule: '6' });
assert(
  'rule="6": trả gir:6 + 3 chú giải = 4 mục',
  r6.totalRules === 1 && r6.totalItems === 4 && r6.rules[0].id === 'gir:6' && r6.rules[0].chuGiaiChiTiet.length === 3,
);

// ── 5. includeExplanatory = false ──────────────────────────────────────────────────────────────
const allNoExp = traNguyenVanGir({ includeExplanatory: false });
assert(
  'includeExplanatory=false (toàn bộ): chỉ 13 QUY_TAC, không CHU_GIAI_CHI_TIET, không trường chuGiaiChiTiet',
  allNoExp.totalRules === 13 &&
    allNoExp.totalItems === 13 &&
    allNoExp.filter.includeExplanatory === false &&
    allNoExp.items.every((x) => x.loai === 'QUY_TAC') &&
    allNoExp.rules.every((r) => !('chuGiaiChiTiet' in r)),
);

const r3cNoExp = traNguyenVanGir({ rule: '3c', includeExplanatory: false });
assert(
  'includeExplanatory=false (rule="3c"): chỉ 2 QUY_TAC (gir:3, gir:3:c)',
  r3cNoExp.totalRules === 2 &&
    r3cNoExp.totalItems === 2 &&
    r3cNoExp.items.map((x) => x.id).join(',') === 'gir:3,gir:3:c',
);

// ── 6. Tích hợp HTTP handler api/dataset.js ────────────────────────────────────────────────────
const savedToken = process.env.HS_API_TOKEN;
process.env.HS_API_TOKEN = 'test-token-v11-gir';

try {
  // 6a. GET khuyết danh lúc 23:40:00+07:00 (2026-12-31T16:40:00Z -> còn đúng 1200s tới nửa đêm VN)
  await withFakeNow('2026-12-31T16:40:00.000Z', async () => {
    const res = mkRes();
    await datasetHandler({ method: 'GET', query: { resource: 'gir', rule: '3c' }, headers: {} }, res);
    assert(
      'GET /api/dataset?resource=gir&rule=3c khuyết danh: 200, không đòi Bearer, X-Access-Mode=public-read, Cache-Tag=hs-public-data, Cache-Control kẹp nửa đêm VN',
      res._s === 200 &&
        res.headers['X-Access-Mode'] === 'public-read' &&
        res.headers['Access-Control-Allow-Origin'] === '*' &&
        res.headers['Cache-Tag'] === 'hs-public-data' &&
        res.headers['Cache-Control'] === 'public, max-age=1200' &&
        res._j?.filter?.rule === '3c' &&
        res._j?.rules?.find((r) => r.id === 'gir:3:c')?.nguyenVan?.includes('phân loại vào nhóm cuối cùng theo thứ tự đánh số'),
      { status: res._s, headers: res.headers },
    );
  });

  // 6b. GET ?explanatory=0 và bí danh tham số q / id / chuGiai
  {
    const resNoExp = mkRes();
    await datasetHandler(
      { method: 'GET', query: { resource: 'gir', rule: '3c', explanatory: '0' }, headers: {} },
      resNoExp,
    );
    assert(
      'GET ?resource=gir&rule=3c&explanatory=0: 200, chỉ trả QUY_TAC (2 mục)',
      resNoExp._s === 200 &&
        resNoExp._j?.totalItems === 2 &&
        resNoExp._j?.items?.every((x) => x.loai === 'QUY_TAC'),
      { status: resNoExp._s, totalItems: resNoExp._j?.totalItems },
    );

    const resAlias = mkRes();
    await datasetHandler(
      { method: 'GET', query: { resource: 'gir', q: 'GIR 3(c)', chuGiai: 'false' }, headers: {} },
      resAlias,
    );
    assert(
      'GET bí danh ?q=GIR 3(c)&chuGiai=false: 200, filter.rule="3c", includeExplanatory=false',
      resAlias._s === 200 &&
        resAlias._j?.filter?.rule === '3c' &&
        resAlias._j?.filter?.includeExplanatory === false &&
        resAlias._j?.totalItems === 2,
      resAlias._j?.filter,
    );
  }

  // 6c. GET có Authorization: Bearer fake -> giữ cứng private, no-store và không có Cache-Tag
  {
    const resAuth = mkRes();
    await datasetHandler(
      {
        method: 'GET',
        query: { resource: 'gir' },
        headers: { authorization: 'Bearer fake' },
      },
      resAuth,
    );
    assert(
      'GET /api/dataset?resource=gir có Authorization: 200, Cache-Control="private, no-store", không có Cache-Tag',
      resAuth._s === 200 &&
        resAuth.headers['Cache-Control'] === 'private, no-store' &&
        resAuth.headers['Cache-Tag'] === undefined &&
        resAuth._j?.totalItems === 54,
      { status: resAuth._s, headers: resAuth.headers },
    );
  }

  // 6d. Lỗi đầu vào: rule=99 -> 400 DAU_VAO_SAI, rule=1a -> 400, explanatory=maybe -> 400
  for (const [label, q] of [
    ['rule=99', { resource: 'gir', rule: '99' }],
    ['rule=1a', { resource: 'gir', rule: '1a' }],
    ['explanatory=maybe', { resource: 'gir', explanatory: 'maybe' }],
  ]) {
    const resErr = mkRes();
    await datasetHandler({ method: 'GET', query: q, headers: {} }, resErr);
    assert(
      `GET lỗi đầu vào (${label}) → 400 DAU_VAO_SAI, no-store, không Cache-Tag`,
      resErr._s === 400 &&
        resErr._j?.error === 'DAU_VAO_SAI' &&
        typeof resErr._j?.message === 'string' &&
        resErr.headers['Cache-Control'] === 'no-store' &&
        resErr.headers['Cache-Tag'] === undefined,
      { status: resErr._s, body: resErr._j, headers: resErr.headers },
    );
  }

  // 6e. POST: khuyết danh bị chặn 401 (không công khai); có Bearer hợp lệ bị chặn 405 Method not allowed
  {
    const resPostAnon = mkRes();
    await datasetHandler({ method: 'POST', query: { resource: 'gir' }, headers: {} }, resPostAnon);
    assert('POST /api/dataset?resource=gir khuyết danh → 401 (POST không công khai)', resPostAnon._s === 401, resPostAnon._s);

    const resPostAuth = mkRes();
    await datasetHandler(
      {
        method: 'POST',
        query: { resource: 'gir' },
        headers: { authorization: 'Bearer test-token-v11-gir' },
      },
      resPostAuth,
    );
    assert('POST /api/dataset?resource=gir có Bearer → 405 Method not allowed', resPostAuth._s === 405, resPostAuth._s);
  }
} finally {
  if (savedToken === undefined) delete process.env.HS_API_TOKEN;
  else process.env.HS_API_TOKEN = savedToken;
}

// ── 7. Kiểm routes.json có rewrite /api/gir → /api/dataset?resource=gir ────────────────────────
const routes = JSON.parse(fs.readFileSync(path.join(root, 'routes.json'), 'utf8'));
const hasGirRoute = (routes.rewrites || []).some(
  (r) => r.source === '/api/gir' && r.destination === '/api/dataset?resource=gir',
);
assert('routes.json có rewrite /api/gir → /api/dataset?resource=gir', hasGirRoute);

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
