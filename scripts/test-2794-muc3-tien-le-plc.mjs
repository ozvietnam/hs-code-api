#!/usr/bin/env node
/**
 * Issue #2794 Mục 3 — tra_tien_le cho mô đun định vị / xuất xung / chuyển động PLC
 * và cờ cảnh báo tiền lệ khác mã 8 số trong cùng phân nhóm 6 số trên api/dataset.js.
 */
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
process.env.HS_PUBLIC_READ = 'true';

const handler = require('../api/dataset.js');
const ps = require('../lib/precedent-search.js');
const { NGUONG_KHOP_TIEN_LE } = ps;

let passed = 0;
let failed = 0;

function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function callPrecedents(query) {
  const res = {
    statusCode: 0,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    getHeader(k) { return this.headers[k]; },
    removeHeader(k) { delete this.headers[k]; },
    status(c) { this.statusCode = c; return this; },
    json(p) { this.body = p; return this; },
    end() { return this; },
  };
  await handler(
    {
      method: 'GET',
      url: '/api/precedents',
      query: { resource: 'precedents', ...query },
      headers: {},
    },
    res
  );
  return res;
}

const MA_NHIEU_THUC_PHAM = new Set(['17019100', '21039000', '29362800']);
const TRUY_VAN_PLC = [
  'mô đun định vị PLC',
  'positioning module',
  'pulse output',
  'mô đun xuất xung',
  'motion module',
];

// ── 1. Cả 5 truy vấn PLC / mô đun định vị / xuất xung / chuyển động ─────────
for (const q of TRUY_VAN_PLC) {
  const r = await callPrecedents({ q });
  const b = r.body || {};
  const topList = (Array.isArray(b.matches) && b.matches.length > 0) ? b.matches : (b.ganKetQua || []);
  const hsList = topList.map((m) => String(m.finalHsCode || ''));
  const tbList = topList.map((m) => m.precedent?.tbTchqNumber);
  const nhom853710 = (b.tienLeKhacMaCungPhanNhom || []).find((x) => x.phanNhom6 === '853710');
  const dsMa853710 = (nhom853710?.danhSachMa || []).map((x) => x.hsCode);
  const muc19 = (nhom853710?.danhSachMa || []).find((x) => x.hsCode === '85371019');
  const muc99 = (nhom853710?.danhSachMa || []).find((x) => x.hsCode === '85371099');

  check(
    `[q="${q}"] HTTP 200, giữ ngưỡng found=false, không rò uuTienNhom và đẩy kết quả mở rộng vào ganKetQua dưới 0.55`,
    r.statusCode === 200
      && b.found === false
      && Array.isArray(b.matches)
      && b.matches.length === 0
      && b.nguong === NGUONG_KHOP_TIEN_LE
      && topList.length > 0
      && topList.every((m) => typeof m.similarity === 'number' && m.similarity < NGUONG_KHOP_TIEN_LE && m.duoiNguong === true && m.uuTienNhom === undefined),
    JSON.stringify({ status: r.statusCode, found: b.found, sims: topList.map((m) => [m.similarity, m.uuTienNhom]) })
  );

  check(
    `[q="${q}"] top kết quả thuộc phân nhóm 853710 (gồm 85371099 và 85371019) và không có nhiễu 17019100/21039000/29362800`,
    hsList.some((h) => h === '85371099')
      && hsList.some((h) => h === '85371019')
      && hsList.every((h) => h.startsWith('853710'))
      && hsList.every((h) => !MA_NHIEU_THUC_PHAM.has(h))
      && tbList.includes('620/TB-TCHQ')
      && tbList.includes('4800/TB-TCHQ')
      && tbList.includes('14061/TB-CHQ'),
    JSON.stringify({ hsList, tbList })
  );

  check(
    `[q="${q}"] có tuDongNghiaMoRong, coTienLeKhacMaCungPhanNhom=true và liệt kê đủ 85371019 + 85371099`,
    Array.isArray(b.tuDongNghiaMoRong)
      && b.tuDongNghiaMoRong.length >= 1
      && b.coTienLeKhacMaCungPhanNhom === true
      && Boolean(nhom853710)
      && dsMa853710.includes('85371012')
      && dsMa853710.includes('85371019')
      && dsMa853710.includes('85371099')
      && Array.isArray(muc19?.mauSoHieu) && muc19.mauSoHieu.includes('4800/TB-TCHQ')
      && Array.isArray(muc99?.mauSoHieu) && muc99.mauSoHieu.includes('14061/TB-CHQ') && muc99.mauSoHieu.includes('620/TB-TCHQ'),
    JSON.stringify({ tuDongNghiaMoRong: b.tuDongNghiaMoRong, nhom853710 })
  );
}

// ── 2. Khử nhiễu pháp nhân Anh quốc "Plc" (mô phỏng CBP Cadbury Schweppes Plc) ──
{
  ps.reset();
  const flat = ps.loadFlatPrecedents();
  const fakeId = 'tb-CBP-FAKE-CADBURY-PLC';
  const fakeRec = {
    precedentId: fakeId,
    source: 'RULING_CBP',
    loaiNguon: 'RULING_CBP',
    instrumentType: 'RULING',
    country: 'US',
    tbTchqNumber: 'FAKE-PLC-1',
    productName: 'Cadbury Schweppes Plc drink mixes and sugar seasoning',
    productNameRaw: 'Cadbury Schweppes Plc drink mixes and sugar seasoning',
    technicalSpec: 'Imported by Cadbury Schweppes Public Limited Company (Plc), UK.',
    finalHsCode: '17019100',
    outcome: 'APPROVED',
    outcomeHs: '17019100',
    year: 2024,
    issuedDate: null,
    sourceUrl: null,
    sourceFile: null,
    snapshotHash: null,
    retrievedAt: null,
    confusedWith: [],
    _headTokens: new Set(['cadbury', 'schweppes', 'plc', 'drink', 'mixes', 'sugar', 'seasoning']),
    _nameTokens: new Set(['cadbury', 'schweppes', 'plc', 'drink', 'mixes', 'sugar', 'seasoning']),
    _specTokens: new Set(['cadbury', 'schweppes', 'public', 'limited', 'company', 'plc']),
    _xacMinhBase: 'CHUA',
    xacMinh: 'CHUA',
  };
  flat.push(fakeRec);
  try {
    const r = await callPrecedents({ q: 'PLC Cadbury Schweppes' });
    const b = r.body || {};
    const allHits = [...(b.matches || []), ...(b.ganKetQua || [])];
    check(
      'khử nhiễu pháp nhân Anh quốc "Plc": lọc sạch bản ghi Cadbury Schweppes Plc chương 17 khi truy vấn có token PLC',
      allHits.every((m) => m.precedent?.precedentId !== fakeId && m.finalHsCode !== '17019100')
        && allHits.some((m) => m.precedent?.tbTchqNumber === '620/TB-TCHQ'),
      JSON.stringify(allHits.map((m) => [m.finalHsCode, m.precedent?.precedentId, m.similarity]))
    );
  } finally {
    ps.reset();
  }
}

// ── 3. GET /api/precedents?hs=85371019 ──────────────────────────────────────
{
  const r = await callPrecedents({ hs: '85371019' });
  const b = r.body || {};
  const km = b.tienLeKhacMaCungPhanNhom;
  const ds = km?.danhSachMaKhac || [];
  const maList = ds.map((x) => x.hsCode);
  const muc99 = ds.find((x) => x.hsCode === '85371099');
  check(
    // #3306: kho thêm 3528/TB-CHQ (2025) → 85371092 ⇒ phân nhóm 853710 có tiền lệ ở 4 mã 8 số (trước là 3)
    'GET ?hs=85371019: found=true, coTienLeKhacMaCungPhanNhom=true, chứa 85371099, 85371012 và 85371092, không chứa 85371019',
    r.statusCode === 200
      && b.found === true
      && b.coTienLeKhacMaCungPhanNhom === true
      && km?.phanNhom6 === '853710'
      && km?.maDangTra === '85371019'
      && km?.soMaKhac === 3
      && maList.includes('85371099')
      && maList.includes('85371012')
      && maList.includes('85371092')
      && !maList.includes('85371019')
      && Array.isArray(muc99?.mauSoHieu)
      && muc99.mauSoHieu.includes('14061/TB-CHQ')
      && muc99.mauSoHieu.includes('620/TB-TCHQ')
      && typeof km?.canhBaoVi === 'string' && km.canhBaoVi.includes('853710'),
    JSON.stringify({ found: b.found, co: b.coTienLeKhacMaCungPhanNhom, km })
  );
}

// ── 4. GET /api/precedents?hs=85371099 ──────────────────────────────────────
{
  const r = await callPrecedents({ hs: '85371099' });
  const b = r.body || {};
  const km = b.tienLeKhacMaCungPhanNhom;
  const ds = km?.danhSachMaKhac || [];
  const maList = ds.map((x) => x.hsCode);
  const muc19 = ds.find((x) => x.hsCode === '85371019');
  check(
    'GET ?hs=85371099: found=true, coTienLeKhacMaCungPhanNhom=true, chứa 85371019 (có 4800/TB-TCHQ), 85371012 và 85371092',
    r.statusCode === 200
      && b.found === true
      && b.coTienLeKhacMaCungPhanNhom === true
      && km?.phanNhom6 === '853710'
      && km?.maDangTra === '85371099'
      && km?.soMaKhac === 3
      && maList.includes('85371019')
      && maList.includes('85371012')
      && maList.includes('85371092')
      && !maList.includes('85371099')
      && Array.isArray(muc19?.mauSoHieu)
      && muc19.mauSoHieu.includes('4800/TB-TCHQ'),
    JSON.stringify({ found: b.found, co: b.coTienLeKhacMaCungPhanNhom, km })
  );
}

// ── 5. GET /api/precedents?hs=853710 (tiền tố 6 số) ─────────────────────────
{
  const r = await callPrecedents({ hs: '853710' });
  const b = r.body || {};
  const km = b.tienLeKhacMaCungPhanNhom;
  const maList = (km?.danhSachMa || []).map((x) => x.hsCode);
  check(
    'GET ?hs=853710: prefix=true, coTienLeKhacMaCungPhanNhom=true, đủ 4 mã 8 số (85371012, 85371019, 85371092, 85371099)',
    r.statusCode === 200
      && b.found === true
      && b.prefix === true
      && b.coTienLeKhacMaCungPhanNhom === true
      && km?.phanNhom6 === '853710'
      && km?.soMa8CoTienLe === 4
      && maList.length === 4
      && maList.includes('85371012')
      && maList.includes('85371019')
      && maList.includes('85371092')
      && maList.includes('85371099'),
    JSON.stringify({ prefix: b.prefix, co: b.coTienLeKhacMaCungPhanNhom, km })
  );
}

// ── 6. Bảo toàn tienLeAnhEmCungTieuDe (#2824) kèm cờ phân nhóm 6 số ─────────
{
  const r = await callPrecedents({ hs: '85365059' });
  const b = r.body || {};
  const maKhac = (b.tienLeKhacMaCungPhanNhom?.danhSachMaKhac || []).map((x) => x.hsCode);
  check(
    'GET ?hs=85365059 (found=false): giữ nguyên tienLeAnhEmCungTieuDe và gắn coTienLeKhacMaCungPhanNhom=true',
    r.statusCode === 200
      && b.found === false
      && Boolean(b.tienLeAnhEmCungTieuDe)
      && b.coTienLeKhacMaCungPhanNhom === true
      && maKhac.includes('85365051'),
    JSON.stringify({ found: b.found, hasSib: Boolean(b.tienLeAnhEmCungTieuDe), co: b.coTienLeKhacMaCungPhanNhom, maKhac })
  );
}

// ── 7. Ca âm tính: mã 8 số có tiền lệ duy nhất trong phân nhóm 6 số ─────────
{
  const r = await callPrecedents({ hs: '11071000' });
  const b = r.body || {};
  check(
    '[Ca âm tính] GET ?hs=11071000 (mã 8 số duy nhất có tiền lệ trong phân nhóm 110710): coTienLeKhacMaCungPhanNhom=false, không gắn chi tiết',
    r.statusCode === 200
      && b.found === true
      && b.coTienLeKhacMaCungPhanNhom === false
      && !('tienLeKhacMaCungPhanNhom' in b),
    JSON.stringify({ found: b.found, co: b.coTienLeKhacMaCungPhanNhom, hasDetail: 'tienLeKhacMaCungPhanNhom' in b })
  );
}

// ── 8. Bảo toàn truy vấn không liên quan ────────────────────────────────────
{
  const r1 = await callPrecedents({ q: 'nắp che ổ khóa tủ điện bộ phận vỏ tủ bảng điều khiển' });
  const b1 = r1.body || {};
  check(
    '[Bảo toàn] "nắp che ổ khóa tủ điện": vẫn found=false, matches=[], không kích hoạt tuDongNghiaMoRong',
    r1.statusCode === 200
      && b1.found === false
      && Array.isArray(b1.matches) && b1.matches.length === 0
      && !('tuDongNghiaMoRong' in b1),
    JSON.stringify({ found: b1.found, total: b1.total, hasSyn: 'tuDongNghiaMoRong' in b1 })
  );

  const r2 = await callPrecedents({ q: 'bộ truyền động điện cho van bướm' });
  const b2 = r2.body || {};
  check(
    // #3306: sau khi kho thêm 132 tiền lệ TB-CHQ 2025–2026, 94/TB-CHQ (0,389) chen trên 3609/TB-TCHQ (0,385; trước là 0,381, hạng 1).
    // Nghiệm thu #443 là "3609 có trong ganKetQua[] dù found:false" ⇒ ghim hạng ≤ 2, không ghim hạng 1.
    '[Bảo toàn] "bộ truyền động điện cho van bướm": vẫn found=false, 3609/TB-TCHQ trong 2 mục đầu ganKetQua, không kích hoạt tuDongNghiaMoRong',
    r2.statusCode === 200
      && b2.found === false
      && !('tuDongNghiaMoRong' in b2)
      && (b2.ganKetQua || []).slice(0, 2).some((m) => m?.precedent?.precedentId === 'tb-3609-TB-TCHQ'),
    JSON.stringify({ found: b2.found, top2: (b2.ganKetQua || []).slice(0, 2).map((m) => m?.precedent?.precedentId), hasSyn: 'tuDongNghiaMoRong' in b2 })
  );
}

// ── 9. Ca PLC cận ngưỡng không truyền hs: giữ found=false, không cộng khống +0.06, không rò uuTienNhom ──
for (const qCanNguong of ['thiết bị điều khiển lập trình PLC', 'bảng điều khiển PLC']) {
  const r = await callPrecedents({ q: qCanNguong });
  const b = r.body || {};
  const gan = b.ganKetQua || [];
  check(
    `[Cận ngưỡng không hs] "${qCanNguong}": giữ found=false, không rò uuTienNhom, có 620/TB-TCHQ trong ganKetQua`,
    r.statusCode === 200
      && b.found === false
      && Array.isArray(b.matches) && b.matches.length === 0
      && gan.length > 0
      && gan.every((m) => m.uuTienNhom === undefined && m.similarity < NGUONG_KHOP_TIEN_LE)
      && gan.some((m) => m.precedent?.tbTchqNumber === '620/TB-TCHQ' && m.finalHsCode === '85371099'),
    JSON.stringify({ found: b.found, gan: gan.map((m) => [m.finalHsCode, m.precedent?.tbTchqNumber, m.similarity, m.uuTienNhom]) })
  );
}

// ── 10. Ca vốn đã >= 0.55 có từ khóa PLC / "mô đun định vị": giữ nguyên gốc, không rò tuDongNghiaMoRong & uuTienNhom ──
const CA_DA_DAT_NGUONG = [
  { q: 'mô đun định vị GPS', kyVongTb: '6108/TB-TCHQ', kyVongHs: '85235130' },
  { q: 'robot tự hành AGV PLC', kyVongTb: '1538/TB-TCHQ', kyVongHs: '84287000' },
  { q: 'máy cắt điện chân không PLC', kyVongTb: '1213/TCHQ-TXNK', kyVongHs: '85353000' },
];
for (const ca of CA_DA_DAT_NGUONG) {
  const goc = ps.searchPrecedents(ca.q, { topK: 5, minSimilarity: NGUONG_KHOP_TIEN_LE });
  const r = await callPrecedents({ q: ca.q });
  const b = r.body || {};
  const mTop = (b.matches || [])[0];
  check(
    `[Đã đạt ngưỡng] "${ca.q}": giữ found=true, giữ nguyên similarity gốc, không rò tuDongNghiaMoRong và uuTienNhom`,
    r.statusCode === 200
      && b.found === true
      && !('tuDongNghiaMoRong' in b)
      && Array.isArray(b.matches) && b.matches.length > 0
      && b.matches.every((m) => m.uuTienNhom === undefined)
      && mTop?.precedent?.tbTchqNumber === ca.kyVongTb
      && mTop?.finalHsCode === ca.kyVongHs
      && Math.abs(mTop.similarity - goc[0].similarity) < 1e-9,
    JSON.stringify({ found: b.found, hasSyn: 'tuDongNghiaMoRong' in b, top: mTop && [mTop.finalHsCode, mTop.precedent?.tbTchqNumber, mTop.similarity, mTop.uuTienNhom], gocSim: goc[0]?.similarity })
  );
}

// ── 11. Ca âm tính laNhieuPhapNhanPlc: bản ghi thật chương 84/85 chứa PLC không bị lọc nhầm ──
{
  const r84 = await callPrecedents({ q: 'robot tự hành AGV PLC' });
  const r85 = await callPrecedents({ q: 'máy cắt điện chân không PLC' });
  check(
    '[Ca âm tính laNhieuPhapNhanPlc] bản ghi thật chương 84 (1538/TB-TCHQ) và chương 85 (1213/TCHQ-TXNK) không bị lọc nhầm',
    (r84.body?.matches || []).some((m) => m.precedent?.tbTchqNumber === '1538/TB-TCHQ' && m.finalHsCode === '84287000')
      && (r85.body?.matches || []).some((m) => m.precedent?.tbTchqNumber === '1213/TCHQ-TXNK' && m.finalHsCode === '85353000'),
    JSON.stringify({
      r84: (r84.body?.matches || []).map((m) => [m.finalHsCode, m.precedent?.tbTchqNumber]),
      r85: (r85.body?.matches || []).map((m) => [m.finalHsCode, m.precedent?.tbTchqNumber]),
    })
  );
}

// ── 12. Ca biên ?hs=: 4 số, 6 số chỉ có 1 mã 8 số, và đầu vào 2/5/7 chữ số hoặc rác ──
{
  const r4 = await callPrecedents({ hs: '8537' });
  check(
    '[Biên ?hs=8537] mã 4 số: prefix=true và không gắn coTienLeKhacMaCungPhanNhom',
    r4.statusCode === 200
      && r4.body?.found === true
      && r4.body?.prefix === true
      && !('coTienLeKhacMaCungPhanNhom' in (r4.body || {}))
      && !('tienLeKhacMaCungPhanNhom' in (r4.body || {})),
    JSON.stringify({ prefix: r4.body?.prefix, hasFlag: 'coTienLeKhacMaCungPhanNhom' in (r4.body || {}) })
  );

  const r6MotMa = await callPrecedents({ hs: '170191' });
  check(
    '[Biên ?hs=170191] mã 6 số chỉ có 1 mã 8 số (17019100): coTienLeKhacMaCungPhanNhom=false, không gắn chi tiết',
    r6MotMa.statusCode === 200
      && r6MotMa.body?.found === true
      && r6MotMa.body?.prefix === true
      && r6MotMa.body?.coTienLeKhacMaCungPhanNhom === false
      && !('tienLeKhacMaCungPhanNhom' in (r6MotMa.body || {})),
    JSON.stringify({ co: r6MotMa.body?.coTienLeKhacMaCungPhanNhom, hasDetail: 'tienLeKhacMaCungPhanNhom' in (r6MotMa.body || {}) })
  );

  for (const hsBien of ['85371', '8537101', '85', 'abc']) {
    const r = await callPrecedents({ hs: hsBien });
    const b = r.body || {};
    check(
      `[Biên ?hs=${hsBien}] đầu vào không phải 6 hoặc 8 chữ số: không bịa maDangTra đệm 0 và không gắn coTienLeKhacMaCungPhanNhom`,
      r.statusCode === 200
        && !('coTienLeKhacMaCungPhanNhom' in b)
        && !('tienLeKhacMaCungPhanNhom' in b),
      JSON.stringify({ status: r.statusCode, hasFlag: 'coTienLeKhacMaCungPhanNhom' in b, detail: b.tienLeKhacMaCungPhanNhom })
    );
  }
}

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
