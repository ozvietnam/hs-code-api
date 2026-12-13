#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2912 — Góp ý chất lượng dữ liệu & API từ ca thực tế 8505.19 (dải từ cao su):
 *   1. loai-khac-index.json + hs-context.json (85051900, 85059090): sửa đồng bộ theo nguyên văn Chú giải 85.05
 *      (tách riêng nam châm vĩnh cửu / định hình sau từ hóa vs nam châm điện; đủ 4 loại trừ (a) 38.24, (b), (c) 85.23, (đ) 90.18).
 *   2. GET /api/search: khi decisions đã RESOLVED nhóm 4 số, ẩn kết quả nhiễu ngoài nhóm chốt và không phát formWarning FORM_MISMATCH oan.
 *   3. GET /api/precedents?q= (api/dataset.js): chặn cầu nối quốc tế lệch Chương HS khi đã có tiền lệ khớp trực tiếp
 *      hoặc caller truyền ?hs=, giữ nguyên hoàn toàn lib/precedent-search.js cho đường khách L1.
 *   4. GET /api/notes?capDo=nhom|phan_nhom|nhom_va_phan_nhom|chuong|phan|day_du: trả gọn chú giải đúng tầng, kiểm đủ biên.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.HS_API_TOKEN = process.env.HS_API_TOKEN || 'test-2912-token';

const searchHandler = require('../api/search.js');
const notesHandler = require('../api/notes.js');
const datasetHandler = require('../api/dataset.js');

let passed = 0;
let failed = 0;
function kiem(ten, dieuKien, chiTiet) {
  if (dieuKien) {
    passed += 1;
    console.log(`PASS ${ten}`);
  } else {
    failed += 1;
    console.log(`FAIL ${ten}`, chiTiet === undefined ? '' : JSON.stringify(chiTiet).slice(0, 400));
  }
}

function mockRes() {
  return {
    _status: 200,
    _json: null,
    _headers: {},
    setHeader(k, v) { this._headers[String(k).toLowerCase()] = v; },
    getHeader(k) { return this._headers[String(k).toLowerCase()]; },
    status(c) { this._status = c; return this; },
    json(p) { this._json = p; return this; },
    end(p) { if (p) this._json = p; return this; },
  };
}

async function goiGet(handler, url, query) {
  const res = mockRes();
  await handler({
    method: 'GET',
    url,
    query,
    headers: { authorization: `Bearer ${process.env.HS_API_TOKEN}` },
  }, res);
  return res;
}

// ── Mục 1: loai-khac-index.json + hs-context.json đồng bộ theo nguyên văn Chú giải 85.05 ──
{
  const lki = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'loai-khac-index.json'), 'utf8'));
  const ctx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hs-context.json'), 'utf8')).context || {};

  for (const ma of ['85051900', '85059090']) {
    const en = String(lki?.[ma]?.en || '');
    const d = String(ctx?.[ma]?.d || '');
    kiem(`Mục 1 (${ma}): bỏ câu sai "vật liệu từ tính chưa từ hóa (3824)" ở cả 2 tệp nguồn & rút gọn`,
      !/vật liệu từ tính chưa từ hóa\s*\(3824\)/i.test(en)
      && !/vật liệu từ tính chưa từ hóa\s*\(3824\)/i.test(d)
      && d.length > 0
      && en.includes(d),
      { lenEn: en.length, lenD: d.length, d });
    kiem(`Mục 1 (${ma}): giữ đủ 4 loại trừ (a) 38.24 dạng bột/viên, (b) máy/đồ chơi, (c) 85.23, (đ) 90.18`,
      /dạng bột\/viên/i.test(d)
      && /38\.24/.test(d)
      && /85\.23/.test(d)
      && /90\.18/.test(d),
      d);
  }
  kiem('Mục 1 (85051900 vs 85059090): tách riêng bản chất nam châm vĩnh cửu/định hình với nam châm điện',
    /nam châm vĩnh cửu/i.test(ctx['85051900'].d)
    && /đã định hình để trở thành nam châm sau khi từ hóa/i.test(ctx['85051900'].d)
    && /nam châm điện/i.test(ctx['85059090'].d)
    && /8505\.90\.10/.test(ctx['85059090'].d)
    && !/ferrite kết tụ nhựa\/cao su/i.test(ctx['85059090'].d),
    { d19: ctx['85051900'].d, d90: ctx['85059090'].d });
}

// ── Mục 2: /api/search lọc nhiễu khi decisions RESOLVED và bỏ formWarning oan ──
{
  const qChot = 'nam châm dẻo dải từ cao su';
  const rLoc = await goiGet(searchHandler, '/api/search', { q: qChot, limit: '8' });
  const jLoc = rLoc._json || {};
  kiem('Mục 2 (/api/search): trả 200 với decisions RESOLVED 8505',
    rLoc._status === 200
    && Array.isArray(jLoc.decisions)
    && jLoc.decisions.some((d) => d.heading === '8505' && d.status === 'RESOLVED'),
    jLoc.decisions);
  kiem('Mục 2 (/api/search): toàn bộ results nằm trong nhóm 8505 đã chốt (0 mã lạc Chương 40/84/06)',
    Array.isArray(jLoc.results)
    && jLoc.results.length >= 1
    && jLoc.results.every((r) => String(r.hsCode || '').startsWith('8505')),
    (jLoc.results || []).map((r) => r.hsCode));
  kiem('Mục 2 (/api/search): báo rõ số mã ngoài nhóm đã ẩn qua daLocTheoQuyetDinh',
    jLoc.daLocTheoQuyetDinh
    && Array.isArray(jLoc.daLocTheoQuyetDinh.nhomDaChot)
    && jLoc.daLocTheoQuyetDinh.nhomDaChot.includes('8505')
    && jLoc.daLocTheoQuyetDinh.daAnNgoaiNhom >= 1,
    jLoc.daLocTheoQuyetDinh);
  kiem('Mục 2 (/api/search): không phát formWarning FORM_MISMATCH oan khi đã RESOLVED 8505',
    !jLoc.formWarning,
    jLoc.formWarning);

  const rBoLoc = await goiGet(searchHandler, '/api/search', { q: qChot, limit: '8', tatLocQuyetDinh: '1' });
  kiem('Mục 2 (/api/search): &tatLocQuyetDinh=1 khôi phục đầy đủ danh sách trước lọc',
    rBoLoc._status === 200
    && Array.isArray(rBoLoc._json?.results)
    && rBoLoc._json.results.length > jLoc.results.length
    && !rBoLoc._json?.daLocTheoQuyetDinh,
    { filtered: jLoc.results.length, full: rBoLoc._json?.results?.length });

  const rNguyenLieu = await goiGet(searchHandler, '/api/search', { q: 'tấm thép làm khuôn nhựa', limit: '5' });
  kiem('Mục 2 (/api/search): câu nguyên liệu chưa chốt giữ nguyên formWarning FORM_MISMATCH',
    rNguyenLieu._status === 200 && rNguyenLieu._json?.formWarning?.code === 'FORM_MISMATCH',
    rNguyenLieu._json?.formWarning);
}

// ── Mục 3: GET /api/precedents (api/dataset.js) chặn cầu nối quốc tế lệch chương ──
{
  const rNamCham = await goiGet(datasetHandler, '/api/precedents', { resource: 'precedents', q: 'nam châm dẻo dải từ cao su' });
  const mNamCham = rNamCham._json?.matches || [];
  kiem('Mục 3 (GET /api/precedents): giữ đúng tiền lệ VN 307/TB-TCHQ cho 85051900',
    rNamCham._status === 200
    && rNamCham._json?.found === true
    && mNamCham.some((h) => h.precedent?.precedentId === 'tb-307-TB-TCHQ' && h.finalHsCode === '85051900'),
    mNamCham.map((h) => [h.precedent?.precedentId, h.finalHsCode, h.similarity]));
  kiem('Mục 3 (GET /api/precedents): loại bỏ hoàn toàn cầu nối quốc tế sai chương (khác Chương 85)',
    mNamCham.filter((h) => h.loaiNguon !== 'TB-TCHQ' && !String(h.finalHsCode || '').startsWith('85')).length === 0,
    mNamCham.filter((h) => h.loaiNguon !== 'TB-TCHQ').map((h) => [h.precedent?.precedentId, h.finalHsCode]));

  const rDaiTu = await goiGet(datasetHandler, '/api/precedents', { resource: 'precedents', q: 'dải từ cao su' });
  const mDaiTu = rDaiTu._json?.matches || [];
  kiem('Mục 3 (GET /api/precedents): "dải từ cao su" không bị lọt CBP M82912 qua cầu nối sai chương',
    mDaiTu.length > 0 && mDaiTu.every((h) => !h._bridgeBoosted && !h.viConfusedWith),
    mDaiTu.map((h) => [h.precedent?.precedentId, h.finalHsCode, h._bridgeBoosted]));

  const rGlove = await goiGet(datasetHandler, '/api/precedents', { resource: 'precedents', q: 'glove box gas purification' });
  const idsGlove = (rGlove._json?.ganKetQua || []).map((h) => String(h.precedent?.precedentId || ''));
  kiem('Mục 3 (GET /api/precedents): giữ trọn bộ ba cùng chương "glove box gas purification" trong ganKetQua',
    idsGlove.some((id) => id.includes('1679759'))
    && idsGlove.some((id) => id.includes('M82907'))
    && idsGlove.some((id) => id.includes('842139')),
    idsGlove);

  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'soat', 'ca-tong-hop.json'), 'utf8')).ca || [];
  const saiChuongIntl = [];
  for (const c of golden) {
    const chapDung = String(c.maDung || '').replace(/\D/g, '').slice(0, 2);
    const r = await goiGet(datasetHandler, '/api/precedents', { resource: 'precedents', q: c.moTa });
    for (const h of r._json?.matches || []) {
      if (h.loaiNguon !== 'TB-TCHQ' && String(h.finalHsCode || '').slice(0, 2) !== chapDung) {
        saiChuongIntl.push({ id: c.id, expected: chapDung, got: h.precedent?.precedentId, gotHs: h.finalHsCode });
      }
    }
  }
  kiem('Mục 3 (38 ca vàng qua GET /api/precedents): 0 tiền lệ quốc tế sai chương vượt ngưỡng 0,55',
    saiChuongIntl.length === 0,
    saiChuongIntl.slice(0, 5));
}

// ── Mục 4: /api/notes?capDo=... gọn nhẹ & đủ biên ──────────────────────────────
{
  const rMacDinh = await goiGet(notesHandler, '/api/notes', { hs: '85051900' });
  const lenMacDinh = JSON.stringify(rMacDinh._json).length;

  const rNhom = await goiGet(notesHandler, '/api/notes', { hs: '85051900', capDo: 'nhom' });
  const jNhom = rNhom._json || {};
  const lenNhom = JSON.stringify(jNhom).length;
  kiem('Mục 4 (/api/notes capDo=nhom): trả 200, chỉ 1 tầng HEADING giữ nguyên chú giải nhóm 8505 và JSON < 12.000 ký tự (< một nửa mặc định)',
    rNhom._status === 200
    && jNhom.found === true
    && jNhom.capDo === 'nhom'
    && Array.isArray(jNhom.chain)
    && jNhom.chain.length === 1
    && jNhom.chain[0].level === 'HEADING'
    && /Fe rít từ tính có bổ sung thêm một chất gắn kết/i.test(jNhom.chain[0].noteVi || '')
    && lenNhom < 12000
    && lenNhom < lenMacDinh / 2,
    { lenMacDinh, lenNhom, levels: (jNhom.chain || []).map((c) => c.level) });

  const rNhomPn = await goiGet(notesHandler, '/api/notes', { hs: '85051900', capDo: 'nhom_va_phan_nhom' });
  const jNhomPn = rNhomPn._json || {};
  const lenNhomPn = JSON.stringify(jNhomPn).length;
  kiem('Mục 4 (/api/notes capDo=nhom_va_phan_nhom): trả đúng 2 tầng HEADING + SUBHEADING và < 12.000 ký tự (< một nửa mặc định)',
    rNhomPn._status === 200
    && jNhomPn.capDo === 'nhom_va_phan_nhom'
    && (jNhomPn.chain || []).map((c) => c.level).join(',') === 'HEADING,SUBHEADING'
    && lenNhomPn < 12000
    && lenNhomPn < lenMacDinh / 2,
    { lenNhomPn, lenMacDinh, levels: (jNhomPn.chain || []).map((c) => c.level) });

  const rHeadingNhom = await goiGet(notesHandler, '/api/notes', { heading: '8505', capDo: 'nhom' });
  kiem('Mục 4 (/api/notes heading=8505&capDo=nhom): hỗ trợ tra trực tiếp theo heading 4 số',
    rHeadingNhom._status === 200
    && rHeadingNhom._json?.chain?.length === 1
    && rHeadingNhom._json?.chain[0]?.level === 'HEADING'
    && JSON.stringify(rHeadingNhom._json).length < 12000,
    rHeadingNhom._json);

  const rHeadingDayDu = await goiGet(notesHandler, '/api/notes', { heading: '8505', capDo: 'day_du' });
  const levelsHeadingDayDu = (rHeadingDayDu._json?.chain || []).map((c) => c.level).join(',');
  kiem('Mục 4 (/api/notes heading=8505&capDo=day_du): trả đúng 3 tầng SECTION,CHAPTER,HEADING với hsCode 8505 (không bịa 85050000 hay SUBHEADING 850500)',
    rHeadingDayDu._status === 200
    && Array.isArray(rHeadingDayDu._json?.chain)
    && rHeadingDayDu._json.chain.length === 3
    && levelsHeadingDayDu === 'SECTION,CHAPTER,HEADING'
    && rHeadingDayDu._json.hsCode === '8505',
    { status: rHeadingDayDu._status, len: rHeadingDayDu._json?.chain?.length, levels: levelsHeadingDayDu, hsCode: rHeadingDayDu._json?.hsCode });

  const rChapNhom = await goiGet(notesHandler, '/api/notes', { chapter: '85', capDo: 'nhom' });
  kiem('Mục 4 (/api/notes chapter=85&capDo=nhom): trả 400 MISSING_HS_OR_HEADING rõ ràng',
    rChapNhom._status === 400 && rChapNhom._json?.error === 'MISSING_HS_OR_HEADING',
    rChapNhom);

  const rChapPhan = await goiGet(notesHandler, '/api/notes', { chapter: '85', capDo: 'phan' });
  kiem('Mục 4 (/api/notes chapter=85&capDo=phan): trả 200 chỉ tầng SECTION của Chương 85',
    rChapPhan._status === 200
    && rChapPhan._json?.chain?.length === 1
    && rChapPhan._json.chain[0].level === 'SECTION'
    && rChapPhan._json.chain[0].code === 'XVI',
    rChapPhan._json?.chain);

  const rLoi = await goiGet(notesHandler, '/api/notes', { hs: '85051900', capDo: 'khong_hop_le' });
  kiem('Mục 4 (/api/notes capDo lạ): trả 400 INVALID_CAP_DO',
    rLoi._status === 400 && rLoi._json?.error === 'INVALID_CAP_DO',
    rLoi);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
