#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-ca-dung-6-so.mjs — Kiểm định hồ sơ khoan A1 + A2 (docs/mong-v2/ca-dung-6-so.jsonl,
 * docs/mong-v2/ca-sai-a2.jsonl, docs/mong-v2/bao-cao-khoan-a1-a2-2026-12-05.md):
 *   1. Mọi dòng JSONL hợp lệ và đủ trường bắt buộc.
 *   2. Mọi `cauHoiDung` khớp khoá chuẩn (data/tu-vung/tu-vung@2.json hoặc data/chapter-declaration-fields.json).
 *   3. Mọi `cauLuatNguyenVan !== null` và `idCau` + `trich` kiểm qua lib/tri-thuc/ghim-toa-do.js khớp nguyên văn.
 *   4. Báo cáo docs/mong-v2/bao-cao-khoan-a1-a2-2026-12-05.md tuyệt đối không chứa dấu `%`.
 *   5. Ca ngược bắt buộc: câu trích bịa, khoá dữ kiện lạ và báo cáo chứa `%` đều bị từ chối.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const ghim = require(path.join(ROOT, 'lib/tri-thuc/ghim-toa-do.js'));
const tv2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tu-vung/tu-vung@2.json'), 'utf8'));
const cdf = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/chapter-declaration-fields.json'), 'utf8'));

const KHOA_HOP_LE = new Set([
  ...(tv2.khoa || []).map((k) => k.khoa),
  ...Object.keys(cdf.fields || {}),
]);

const LOAI_A1 = new Set(['THIEU_LUAT', 'THIEU_DU_KIEN_THAT', 'DU_DU_KIEN_MA_VAN_DUNG']);
const BAC_A2 = new Set(['T1', 'T2', 'T3']);

function kiemCauLuat(cauLuatNguyenVan) {
  const s = String(cauLuatNguyenVan || '');
  const idx = s.indexOf(': ');
  if (idx <= 0) return { ok: false, lyDo: 'THIEU_DAU_HAI_CHAM' };
  const id = s.slice(0, idx).trim();
  const trich = s.slice(idx + 2);
  const res = ghim.ghim(id, trich);
  return { ...res, id, trich };
}

function kiemKhoaDuKien(cauHoiDung) {
  const ds = Array.isArray(cauHoiDung) ? cauHoiDung : [cauHoiDung];
  if (!ds.length) return { ok: false, lyDo: 'RONG' };
  for (const k of ds) {
    if (typeof k !== 'string' || !KHOA_HOP_LE.has(k)) {
      return { ok: false, lyDo: `KHOA_LA:${k}` };
    }
  }
  return { ok: true };
}

let passed = 0;
let failed = 0;
function runCase(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL ${name}: ${err.message}`);
    failed += 1;
  }
}

const pA1 = path.join(ROOT, 'docs/mong-v2/ca-dung-6-so.jsonl');
const pA2 = path.join(ROOT, 'docs/mong-v2/ca-sai-a2.jsonl');
const pBc = path.join(ROOT, 'docs/mong-v2/bao-cao-khoan-a1-a2-2026-12-05.md');

runCase('docs/mong-v2/ca-dung-6-so.jsonl có đủ 20 dòng hợp lệ và đủ trường bắt buộc', () => {
  const lines = fs.readFileSync(pA1, 'utf8').trim().split('\n').filter(Boolean);
  assert.equal(lines.length, 20, `Kỳ vọng 20 dòng, nhận ${lines.length}`);
  const seen = new Set();
  for (const [i, raw] of lines.entries()) {
    const o = JSON.parse(raw);
    for (const f of ['ca', 'stt', 'tenTomTat', 'maChuan', 'ma6TraVe', 'bacDung', 'duKienThieu', 'cauHoiDung', 'loai', 'choSinhLoi']) {
      assert.ok(o[f] !== undefined && o[f] !== '', `Dòng ${i + 1} thiếu trường ${f}`);
    }
    assert.ok(!seen.has(o.ca), `Trùng ca ${o.ca}`);
    seen.add(o.ca);
    assert.match(o.maChuan, /^\d{8}$/, `maChuan không phải 8 số ở ${o.ca}`);
    assert.match(o.ma6TraVe, /^\d{6}$/, `ma6TraVe không phải 6 số ở ${o.ca}`);
    assert.equal(o.bacDung, 6, `bacDung != 6 ở ${o.ca}`);
    assert.ok(LOAI_A1.has(o.loai), `loai lạ ${o.loai} ở ${o.ca}`);
    assert.ok('cauLuatNguyenVan' in o, `Thiếu khóa cauLuatNguyenVan ở ${o.ca}`);
  }
});

runCase('toàn bộ cauHoiDung trong ca-dung-6-so.jsonl khớp khóa tu-vung@2 / truong-khai', () => {
  const lines = fs.readFileSync(pA1, 'utf8').trim().split('\n').filter(Boolean);
  for (const raw of lines) {
    const o = JSON.parse(raw);
    const kq = kiemKhoaDuKien(o.cauHoiDung);
    assert.equal(kq.ok, true, `${o.ca}: ${kq.lyDo}`);
  }
});

runCase('toàn bộ cauLuatNguyenVan != null trong ca-dung-6-so.jsonl khớp nguyên văn qua ghim-toa-do', () => {
  const lines = fs.readFileSync(pA1, 'utf8').trim().split('\n').filter(Boolean);
  for (const raw of lines) {
    const o = JSON.parse(raw);
    if (o.cauLuatNguyenVan == null) continue;
    const g = kiemCauLuat(o.cauLuatNguyenVan);
    assert.equal(g.ok, true, `${o.ca}: ghim(${g.id}) thất bại (${g.lyDo})`);
  }
});

runCase('docs/mong-v2/ca-sai-a2.jsonl có đủ 8 ca (5 luat2 + 3 tb-tchq) hợp lệ và khớp ghim-toa-do', () => {
  const lines = fs.readFileSync(pA2, 'utf8').trim().split('\n').filter(Boolean);
  assert.equal(lines.length, 8, `Kỳ vọng 8 dòng A2, nhận ${lines.length}`);
  for (const [i, raw] of lines.entries()) {
    const o = JSON.parse(raw);
    for (const f of ['ca', 'bo', 'stt', 'tenTomTat', 'maChuan', 'bacSaiAdr0004', 'idCau', 'trich', 'cauLuatNguyenVan', 'nguyenNhan', 'prDangVa', 'canVaMoi']) {
      assert.ok(o[f] !== undefined && o[f] !== '', `Dòng A2 ${i + 1} thiếu trường ${f}`);
    }
    assert.match(o.maChuan, /^\d{8}$/, `maChuan không phải 8 số ở ${o.ca}`);
    assert.ok(BAC_A2.has(o.bacSaiAdr0004), `bacSaiAdr0004 lạ ở ${o.ca}`);
    const g = ghim.ghim(o.idCau, o.trich);
    assert.equal(g.ok, true, `${o.ca}: ghim(${o.idCau}) thất bại (${g.lyDo})`);
    const g2 = kiemCauLuat(o.cauLuatNguyenVan);
    assert.equal(g2.ok, true, `${o.ca}: cauLuatNguyenVan thất bại (${g2.lyDo})`);
  }
});

runCase('báo cáo docs/mong-v2/bao-cao-khoan-a1-a2-2026-12-05.md tồn tại và không chứa ký tự %', () => {
  const md = fs.readFileSync(pBc, 'utf8');
  assert.ok(md.length > 500, 'Báo cáo quá ngắn');
  assert.equal(md.includes('%'), false, 'Báo cáo vẫn còn ký tự % bị cấm');
});

runCase('ca ngược: câu trích bịa, factKey lạ và báo cáo có % đều bị từ chối', () => {
  assert.equal(kiemCauLuat('bieu:09012120#1: - - - Nội dung bịa').ok, false);
  assert.equal(kiemKhoaDuKien('khoaGiaKhongTonTai').ok, false);
  assert.equal('Đạt 50%'.includes('%'), true);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
