#!/usr/bin/env node
// scripts/test-3116-chang-cuoi.mjs — Kiem thu cho the #3116 (tach ly do dung, ngan sach luot, lo thu 10 nhom).
// Khong dung ky tu phan tram ASCII.
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  phanTichTranLuot,
  phanTichThamSo,
  chayDoHoiThoai,
} from './do-hoi-thoai.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { TRAN_LUOT_HOI } = require('../lib/tri-thuc/hoi-thoai');

let xanh = 0;
let do_ = 0;
async function test(ten, fn) {
  try {
    await fn();
    xanh += 1;
    console.log(`PASS ${ten}`);
  } catch (e) {
    do_ += 1;
    console.log(`FAIL ${ten} — ${e?.message || e}`);
  }
}

await test('TRAN_LUOT_HOI mac dinh van la 4', () => {
  assert.equal(TRAN_LUOT_HOI, 4);
});

await test('0 ky tu ASCII 0x25 trong scripts/do-hoi-thoai.mjs va test-3116', () => {
  for (const rel of ['scripts/do-hoi-thoai.mjs', 'scripts/test-3116-chang-cuoi.mjs']) {
    const buf = fs.readFileSync(path.join(GOC, rel));
    assert.equal(buf.includes(0x25), false, `${rel} chua byte 0x25`);
  }
});

await test('phanTichTranLuot va phanTichThamSo hop le va tu choi sai', () => {
  assert.equal(phanTichTranLuot(null), null);
  assert.equal(phanTichTranLuot(''), null);
  assert.equal(phanTichTranLuot('5'), 5);
  assert.throws(() => phanTichTranLuot('0'));
  assert.throws(() => phanTichTranLuot('21'));
  assert.throws(() => phanTichTranLuot('abc'));
  assert.throws(() => phanTichTranLuot('4.5'));

  const macDinh = phanTichThamSo([]);
  assert.equal(macDinh.tranLuot, undefined);
  assert.equal(macDinh.mienLuotHoiMo, undefined);

  const tuyChon = phanTichThamSo(['--dieu-phoi=ghep-chuoi', '--tran-luot=5', '--mien-luot-hoi-mo']);
  assert.equal(tuyChon.tranLuot, 5);
  assert.equal(tuyChon.mienLuotHoiMo, true);
});

await test('ghiKetQuaCa xuat du truong chi tiet cho Viec 1 va Viec 2', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-3116-'));
  const outFile = path.join(tmpDir, 'kq.json');
  try {
    const kq = await chayDoHoiThoai({
      buoc: 100,
      gioiHan: 15,
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      hoiMoBuoc0: true,
      gopBacCay: 8,
      nguoi: 'TIEN_TRI',
      ghiKetQuaCa: outFile,
    });
    assert.equal(kq.dat, true);
    assert.equal(kq.soLieu.thongKeLuotThucHoi.tranLuot, 4);
    assert.equal(kq.soLieu.thongKeLuotThucHoi.mienLuotHoiMo, false);
    assert.equal(kq.soLieu.thongKeLuotThucHoi.soCaTu5LuotTroLen, 0);

    const saved = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(saved.ca.length, kq.soLieu.soCa);
    for (const r of saved.ca) {
      assert.equal(typeof r.id, 'string');
      assert.equal(typeof r.soLuotDaDung, 'number');
      assert.equal(typeof r.soUngVien8ConSong, 'number');
      assert.equal(Array.isArray(r.luotCauMo), true);
      assert.equal(Array.isArray(r.luotNhanDang), true);
      assert.equal(Array.isArray(r.luotCayBieu), true);
      assert.equal(typeof r.luotTheoLoai, 'object');
      const tongLoai = r.luotTheoLoai.cauMo + r.luotTheoLoai.nhanDang + r.luotTheoLoai.cayBieu + r.luotTheoLoai.s8Bac4 + r.luotTheoLoai.khac;
      assert.equal(tongLoai, r.soLuotDaDung);
    }

    const kq5 = await chayDoHoiThoai({
      buoc: 100,
      gioiHan: 15,
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      hoiMoBuoc0: true,
      gopBacCay: 8,
      nguoi: 'TIEN_TRI',
      tranLuot: 5,
    });
    assert.equal(kq5.dat, true);
    assert.equal(kq5.soLieu.thongKeLuotThucHoi.tranLuot, 5);

    const kqMien = await chayDoHoiThoai({
      buoc: 100,
      gioiHan: 15,
      dieuPhoi: 'ghep-chuoi',
      nhanDangNhom: true,
      boMaCu: true,
      hoiMoBuoc0: true,
      gopBacCay: 8,
      nguoi: 'TIEN_TRI',
      mienLuotHoiMo: true,
    });
    assert.equal(kqMien.dat, true);
    assert.equal(kqMien.soLieu.thongKeLuotThucHoi.mienLuotHoiMo, true);
    assert.equal(kqMien.soLieu.thongKeLuotThucHoi.tranLuot, 4);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

console.log(`TONG_3116: xanh=${xanh} do=${do_}`);
process.exit(do_ === 0 ? 0 : 1);
