#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2912 — Góp ý chất lượng dữ liệu & API từ ca thực tế 8505.19 (dải từ cao su):
 *   1. hs-context.json (85051900, 85059090): sửa lỗi mâu thuẫn Chú giải 85.05 (chỉ loại trừ ferrite + chất gắn kết dạng bột/viên sang 38.24).
 *   2. GET /api/search: khi decisions đã RESOLVED nhóm 4 số, ẩn kết quả nhiễu ngoài nhóm chốt và không phát formWarning FORM_MISMATCH oan.
 *   3. searchPrecedents: chặn cầu nối quốc tế kéo nhầm tiền lệ khác chương/nhóm vào ngưỡng 0,55.
 *   4. GET /api/notes?capDo=nhom|phan_nhom|nhom_va_phan_nhom: trả gọn chú giải đúng tầng, giảm mạnh dung lượng JSON cho AI/MCP.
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
const { searchPrecedents, NGUONG_KHOP_TIEN_LE } = require('../lib/precedent-search.js');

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

// ── Mục 1: hs-context.json 85051900 & 85059090 bám nguyên văn Chú giải 85.05 ───
{
  const ctx = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hs-context.json'), 'utf8')).context || {};
  for (const ma of ['85051900', '85059090']) {
    const entry = ctx[ma];
    const d = String(entry?.d || '');
    kiem(`Mục 1 (${ma}): bỏ câu sai "vật liệu từ tính chưa từ hóa (3824)"`,
      Boolean(entry) && !/vật liệu từ tính chưa từ hóa\s*\(3824\)/i.test(d),
      d);
    kiem(`Mục 1 (${ma}): giữ mặt hàng đã định hình sau từ hóa và nêu đúng loại trừ (a) dạng bột/viên sang 38.24`,
      /đã định hình để trở thành nam châm/i.test(d)
      && /dạng bột hoặc dạng viên/i.test(d)
      && /38\.24/.test(d),
      d);
  }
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

// ── Mục 3: searchPrecedents chặn cầu nối quốc tế kéo nhầm tiền lệ khác chương ─
{
  const rNamCham = searchPrecedents('nam châm dẻo dải từ cao su', { topK: 10, minSimilarity: NGUONG_KHOP_TIEN_LE });
  kiem('Mục 3 (searchPrecedents): giữ đúng tiền lệ VN 307/TB-TCHQ cho 85051900',
    rNamCham.some((h) => h.precedent.precedentId === 'tb-307-TB-TCHQ' && h.finalHsCode === '85051900'),
    rNamCham.map((h) => [h.precedent.precedentId, h.finalHsCode, h.similarity]));
  kiem('Mục 3 (searchPrecedents): loại bỏ hoàn toàn tiền lệ quốc tế sai chương (khác Chương 85)',
    rNamCham.filter((h) => h.loaiNguon !== 'TB-TCHQ' && !String(h.finalHsCode || '').startsWith('85')).length === 0,
    rNamCham.filter((h) => h.loaiNguon !== 'TB-TCHQ').map((h) => [h.precedent.precedentId, h.finalHsCode]));

  const rDaiTu = searchPrecedents('dải từ cao su', { topK: 10, minSimilarity: NGUONG_KHOP_TIEN_LE });
  kiem('Mục 3 (searchPrecedents): "dải từ cao su" không bị lọt CBP M82912 hay tiền lệ quốc tế khác chương',
    rDaiTu.filter((h) => h.loaiNguon !== 'TB-TCHQ').length === 0,
    rDaiTu.filter((h) => h.loaiNguon !== 'TB-TCHQ').map((h) => [h.precedent.precedentId, h.finalHsCode]));

  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'soat', 'ca-tong-hop.json'), 'utf8')).ca || [];
  const saiChuongIntl = [];
  for (const c of golden) {
    const chapDung = String(c.maDung || '').replace(/\D/g, '').slice(0, 2);
    const hits = searchPrecedents(c.moTa, { topK: 5, minSimilarity: NGUONG_KHOP_TIEN_LE });
    for (const h of hits) {
      if (h.loaiNguon !== 'TB-TCHQ' && String(h.finalHsCode || '').slice(0, 2) !== chapDung) {
        saiChuongIntl.push({ id: c.id, expected: chapDung, got: h.precedent.precedentId, gotHs: h.finalHsCode });
      }
    }
  }
  kiem('Mục 3 (38 ca vàng): 0 tiền lệ quốc tế sai chương vượt ngưỡng 0,55',
    saiChuongIntl.length === 0,
    saiChuongIntl.slice(0, 5));
}

// ── Mục 4: /api/notes?capDo=nhom|nhom_va_phan_nhom gọn nhẹ cho AI/MCP ──────────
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

  const rHeadingOnly = await goiGet(notesHandler, '/api/notes', { heading: '8505', capDo: 'nhom' });
  kiem('Mục 4 (/api/notes heading=8505&capDo=nhom): hỗ trợ tra trực tiếp theo heading 4 số',
    rHeadingOnly._status === 200
    && rHeadingOnly._json?.chain?.length === 1
    && rHeadingOnly._json?.chain[0]?.level === 'HEADING'
    && JSON.stringify(rHeadingOnly._json).length < 12000,
    rHeadingOnly._json);

  const rLoi = await goiGet(notesHandler, '/api/notes', { hs: '85051900', capDo: 'khong_hop_le' });
  kiem('Mục 4 (/api/notes capDo lạ): trả 400 INVALID_CAP_DO',
    rLoi._status === 400 && rLoi._json?.error === 'INVALID_CAP_DO',
    rLoi);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
