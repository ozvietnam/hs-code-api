#!/usr/bin/env node
// scripts/test-di-bang-diem-mo-ho.mjs — M-83 (#2514, lô 2 việc 3):
// Kiểm bảng xếp hạng điểm mơ hồ 16 chương trên main (đối chiếu tay QT bieu:8501 = 8 điểm, 61 mã 8 số) và ca ngược.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BA_NHOM_KET_LUAN,
  xepHangDiemMoHo,
  taoBaoCaoMarkdown,
  kiemXepHangDiemMoHo,
} from './di-bang/xep-hang-diem-mo-ho.mjs';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (e) {
    console.error(`FAIL ${name}: ${e.message}`);
    failed += 1;
  }
}

test('Ca đối chiếu QT: nhóm 85.01 (bieu:8501) có đúng 8 điểm mơ hồ và 61 mã 8 số', () => {
  const kq = xepHangDiemMoHo();
  const n8501 = kq.theoNhom.find((x) => x.nhom === 'bieu:8501');
  assert.ok(n8501, 'Phải có nhóm bieu:8501 trong theoNhom');
  assert.equal(n8501.soDiemMoHo, 8, `bieu:8501 phải có đúng 8 điểm mơ hồ, nhận ${n8501.soDiemMoHo}`);
  assert.equal(n8501.soMa8, 61, `bieu:8501 phải có đúng 61 mã 8 số, nhận ${n8501.soMa8}`);
  assert.equal(kq.tongQuan.doiChieu8501.soDiemMoHo, 8);
  assert.equal(kq.tongQuan.doiChieu8501.soMa8, 61);
});

test('Đủ 16 chương, tách trọn 3 nhóm kết luận (CHƯA ĐỦ DỮ KIỆN / CHỐT KÈM GIẢ ĐỊNH / CHỐT), xếp giảm dần theo mã 8 số', () => {
  const kq = xepHangDiemMoHo();
  const tq = kq.tongQuan;
  assert.ok(tq.soChuong >= 16, `Phải phủ tối thiểu 16 chương, nhận ${tq.soChuong}`);
  assert.equal(tq.soKetLuanLa, 0, 'Không được có điểm mơ hồ mang kết luận ngoài 3 nhóm chuẩn');
  assert.equal(tq.soChuaDuDuKien + tq.soChotKemGiaDinh + tq.soChot, tq.tongDiemMoHo);
  assert.equal(tq.coCauHoiKhach + tq.khongCauHoiKhach, tq.tongDiemMoHo);
  for (const nhomKl of BA_NHOM_KET_LUAN) {
    const arr = kq.theoKetLuan[nhomKl];
    assert.ok(Array.isArray(arr) && arr.length > 0, `Nhóm ${nhomKl} phải có dữ liệu`);
    for (let i = 0; i < arr.length; i += 1) {
      assert.ok(arr[i].soMa8AnhHuong >= 1, `${arr[i].id} phải ảnh hưởng >= 1 mã 8 số`);
      if (i > 0) {
        assert.ok(arr[i].soMa8AnhHuong <= arr[i - 1].soMa8AnhHuong, `${nhomKl} không xếp giảm dần tại ${i}`);
      }
    }
  }
});

test('kiemXepHangDiemMoHo PASS khớp tuyệt đối với docs/di-bang/diem-mo-ho-xep-hang.{json,md} và 0 ký hiệu phần trăm', () => {
  const r = kiemXepHangDiemMoHo();
  assert.equal(r.ok, true, `Có ${r.loi.length} lỗi: ${r.loi.join(' | ')}`);
  const md = taoBaoCaoMarkdown(xepHangDiemMoHo());
  assert.equal(/%/.test(md), false, 'Báo cáo Markdown không được chứa ký hiệu phần trăm');
});

test('CA NGƯỢC: kiemXepHangDiemMoHo báo FAIL khi tệp JSON bị lệch hoặc thiếu', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-dmh-xh-'));
  try {
    const badJson = path.join(tmpDir, 'bad.json');
    const badMd = path.join(tmpDir, 'bad.md');
    fs.writeFileSync(badJson, '{"tongQuan":{}}\n', 'utf8');
    fs.writeFileSync(badMd, '# lech\n', 'utf8');
    const r = kiemXepHangDiemMoHo({ jsonPath: badJson, mdPath: badMd });
    assert.equal(r.ok, false, 'Phải báo FAIL khi tệp JSON/MD lệch');
    assert.ok(r.loi.some((e) => e.includes('lệch')), 'Phải chỉ rõ lỗi lệch dữ liệu');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

console.log(`test-di-bang-diem-mo-ho: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
