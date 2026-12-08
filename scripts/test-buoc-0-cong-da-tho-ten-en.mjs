#!/usr/bin/env node
/**
 * scripts/test-buoc-0-cong-da-tho-ten-en.mjs — Kiểm chứng cổng đa thợ (#2863) & tự gắn tenEn chuẩn biểu thuế.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { RE_TEP_BO_SUNG, kiemTraLuat7810Muc } from './kiem-tu-dien-buoc-0.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

const {
  hieuHangBuoc0,
  datLaiBoNhoDemBuoc0,
  layTenEnNhom4BieuThue,
} = require(path.join(GOC, 'lib/tri-thuc/buoc-0-hieu-hang.js'));

let passed = 0;
function check(ten, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${ten}`);
}

check('1. RE_TEP_BO_SUNG nhận đủ định dạng lô cho Studio, La Hán (lh/nlm) và Quản trị (qt)', () => {
  const hopLe = [
    'khach-that-lo-01.jsonl',
    'khach-that-lo-002.jsonl',
    'khai-that-lo-037.jsonl',
    'lh-lo-001.jsonl',
    'lh-khach-lo-03.jsonl',
    'lh-khai-lo-120.jsonl',
    'qt-lo-010.jsonl',
    'qt-khach-lo-05.jsonl',
    'nlm-lo-008.jsonl',
    'studio-khai-lo-079.jsonl',
  ];
  for (const f of hopLe) {
    assert.ok(RE_TEP_BO_SUNG.test(f), `Phải chấp nhận tệp hợp lệ: ${f}`);
  }
  const sai = [
    'la-tu-dien.jsonl',
    'lh-lo-1.jsonl',
    'khach-that-lo-01.json',
    '../lh-lo-001.jsonl',
    'co-khi-van-bom-84.jsonl',
  ];
  for (const f of sai) {
    assert.ok(!RE_TEP_BO_SUNG.test(f), `Phải chặn tệp sai quy ước: ${f}`);
  }
});

check('2. layTenEnNhom4BieuThue phủ 1.228/1.228 nhóm 4 số Chương 01-97 từ data/bieu-thue + pvtm', () => {
  const tax = JSON.parse(fs.readFileSync(path.join(GOC, 'data/tax.json'), 'utf8'));
  const nhomChuan = [...new Set(Object.keys(tax).map((k) => k.slice(0, 4)).filter((h) => Number(h.slice(0, 2)) <= 97))];
  const thieu = nhomChuan.filter((h) => !layTenEnNhom4BieuThue(h));
  assert.equal(nhomChuan.length, 1228);
  assert.deepEqual(thieu, [], `Còn thiếu tenEn cho nhóm: ${thieu.join(',')}`);
  assert.equal(layTenEnNhom4BieuThue('8714'), 'Parts and accessories of vehicles of headings 87.11 to 87.13');
  assert.equal(layTenEnNhom4BieuThue('8501'), 'Electric motors and generators (excluding generating sets)');
  assert.equal(layTenEnNhom4BieuThue('1109'), 'Wheat gluten; whether or not dried');
  assert.equal(layTenEnNhom4BieuThue('khong-hop-le'), null);
});

check('3. hieuHangBuoc0 tự gắn tenEnBieuThue vào khopTuDienBuoc0 trên mục thật (Lô 01) và không chốt mã', () => {
  datLaiBoNhoDemBuoc0();
  const kq = hieuHangBuoc0('电动车铝制前叉总成');
  assert.equal(kq.khopTuDienBuoc0?.id, 'b0-kt01-001');
  assert.ok(kq.khopTuDienBuoc0?.tenEnBieuThue, 'Phải có tenEnBieuThue');
  assert.equal(
    kq.khopTuDienBuoc0.tenEnBieuThue['8714'],
    'Parts and accessories of vehicles of headings 87.11 to 87.13'
  );
  assert.equal(kq.khongChotMaHsTaiB0, true);
});

check('4. Luật 7 + Luật 8 + Luật 10 chấp nhận mục chuẩn đa thợ và bắt đỏ đúng mục thiếu', () => {
  const mucChuan = {
    id: 'b0-lh001-001',
    cumGoc: ['电动扳手', 'súng siết bu lông dùng pin', 'cordless impact wrench'],
    nhom4DoiChieu: ['8467'],
  };
  kiemTraLuat7810Muc(mucChuan, 'lh-lo-001.jsonl');

  // Ca ngược thiếu tiếng Anh (Luật 7)
  assert.throws(
    () => kiemTraLuat7810Muc({ id: 'b0-lh001-002', cumGoc: ['电动扳手', 'súng siết bu lông'], nhom4DoiChieu: ['8467'] }, 'lh-lo-001.jsonl'),
    /Luật 7/
  );
  // Ca ngược thiếu tiếng Việt (Luật 7)
  assert.throws(
    () => kiemTraLuat7810Muc({ id: 'b0-lh001-003', cumGoc: ['电动扳手', 'cordless impact wrench'], nhom4DoiChieu: ['8467'] }, 'qt-lo-001.jsonl'),
    /Luật 7/
  );
  // Ca ngược cụm tiếng Anh quá ngắn < 6 chữ cái & 1 từ (Luật 8)
  assert.throws(
    () => kiemTraLuat7810Muc({ id: 'b0-lh001-004', cumGoc: ['电动扳手', 'cờ lê điện', 'drill'], nhom4DoiChieu: ['8467'] }, 'qt-lo-001.jsonl'),
    /Luật 8/
  );
  // Ca ngược nhóm 4 số Chương <= 97 không tồn tại (Luật 10)
  assert.throws(
    () => kiemTraLuat7810Muc({ id: 'b0-lh001-005', cumGoc: ['电动扳手', 'súng siết bu lông', 'impact wrench'], nhom4DoiChieu: ['8499'] }, 'lh-lo-001.jsonl'),
    /Luật 10/
  );
});

console.log(`${passed}/4 passed, 0 failed`);
