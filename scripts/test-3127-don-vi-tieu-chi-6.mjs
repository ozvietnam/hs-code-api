#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-3127-don-vi-tieu-chi-6.mjs — Kiem tra #3127 T1:
 *   Do phu 100 phan tram donVi cua tieuChi6[], dong8[].dieuKienSo va dieuKienNut trong data/so-tay/*.json
 *   qua lib/tu-vung.js#chuanDonVi (tu-vung@2.json), dong thoi giu nguyen rang buoc sieu tap @1 va MW != mW.
 *   Tat dinh 100, 0 LLM, 0 mang.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const T = require('../lib/tu-vung.js');

function duyetDieuKien(ds, fn) {
  for (const dk of (ds || [])) {
    if (!dk || typeof dk !== 'object') continue;
    if (Array.isArray(dk.phuongAn)) {
      for (const pa of dk.phuongAn) duyetDieuKien(pa, fn);
    } else {
      fn(dk);
    }
  }
}

await test('1. tu-vung@2 qua luoc do va la sieu tap nghiem ngat cua tu-vung@1', () => {
  const tv1 = T.taiTuVung(T.PHIEN_BAN_KHOA_BENCH);
  const tv2 = T.taiTuVung();
  assert.deepEqual(T.kiemTuVung(tv2), []);
  assert.deepEqual(T.kiemSieuTap(tv1, tv2), []);
});

await test('2. Toan bo tieuChi6[].donVi, dong8[].dieuKienSo va dieuKienNut co donVi deu anh xa qua chuanDonVi', () => {
  const dir = path.resolve('data/so-tay');
  const thieuT6 = [];
  const thieuD8 = [];
  const thieuNut = [];
  let demT6 = 0;
  let demD8 = 0;
  let demNut = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const t of (d.tieuChi6 || [])) {
      if (t?.donVi != null && String(t.donVi).trim() !== '') {
        demT6 += 1;
        if (!T.chuanDonVi(t.donVi)) thieuT6.push(`${f}:${t.hs6}:${t.donVi}`);
      }
    }
    for (const dong of (d.dong8 || [])) {
      duyetDieuKien(dong.dieuKienSo, (dk) => {
        if (dk.donVi != null && String(dk.donVi).trim() !== '') {
          demD8 += 1;
          if (!T.chuanDonVi(dk.donVi)) thieuD8.push(`${f}:${dong.hs}:${dk.donVi}`);
        }
      });
    }
    for (const nut of (d.dieuKienNut || [])) {
      duyetDieuKien(nut.dieuKienSo, (dk) => {
        if (dk.donVi != null && String(dk.donVi).trim() !== '') {
          demNut += 1;
          if (!T.chuanDonVi(dk.donVi)) thieuNut.push(`${f}:${nut.id}:${dk.donVi}`);
        }
      });
    }
  }
  assert.ok(demT6 >= 590, `ky vong >= 590 tieuChi6 co donVi, thay ${demT6}`);
  assert.deepEqual(thieuT6, []);
  assert.ok(demD8 >= 1700, `ky vong >= 1700 dieuKienSo dong8 co donVi, thay ${demD8}`);
  assert.deepEqual(thieuD8, []);
  assert.ok(demNut >= 200, `ky vong >= 200 dieuKienNut co donVi, thay ${demNut}`);
  assert.deepEqual(thieuNut, []);
});

await test('3. Anh xa biet danh moi va bao ve am tinh MW/MV/MA khong ha thanh mili', () => {
  const kyVong = [
    ['tonnes', 'tấn'],
    ['l', 'lít'],
    ['L', 'lít'],
    ['bars', 'bar'],
    ['t per hour', 'tấn/giờ'],
    ['Brix', 'Brix'],
    ['years', 'năm'],
    ['tháng', 'tháng'],
    ['part', 'part'],
    ['persons', 'người'],
    ['°', '°'],
    ['degree', 'độ'],
    ['g/cm3', 'g/cm3'],
    ['gam/100 gam', 'gam/100 gam'],
    ['ml/g', 'ml/g'],
    ['vòng xoắn trên mét', 'vòng/m'],
    ['vòng/m', 'vòng/m'],
    ['kN', 'kN'],
    ['Bq/g', 'Bq/g'],
    ['J/m', 'J/m'],
    ['S', 'S'],
    ['per Kelvin', 'per Kelvin'],
    ['x 10 (to the minus 6) per Kelvin', 'x 10 (to the minus 6) per Kelvin'],
    ['MW', 'MW'],
    ['mW', 'mW'],
  ];
  for (const [dauVao, chuan] of kyVong) {
    assert.equal(T.chuanDonVi(dauVao), chuan, `${dauVao} -> ${chuan}`);
  }
  assert.equal(T.chuanDonVi('MV'), null);
  assert.equal(T.chuanDonVi('MA'), null);
  assert.equal(T.docGiaTri('congSuat', 'máy phát công suất 5 MW').trangThai, 'CHUA_BIET');
});
