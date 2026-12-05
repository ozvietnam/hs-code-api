#!/usr/bin/env node
// scripts/test-di-bang-diem-mo-ho.mjs — M-83 (#2514, lô 2 việc 3):
// Kiểm bảng xếp hạng điểm mơ hồ (đối chiếu tay QT bieu:8501 = 8 điểm, 61 mã 8 số),
// bất biến toàn kho (an toàn không kẹt chéo với PR M-82 thêm chương mới), và ca thuận/nghịch cho --kiem.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BA_NHOM_KET_LUAN,
  xepHangDiemMoHo,
  taoBaoCaoMarkdown,
  kiemXepHangDiemMoHo,
} from './di-bang/xep-hang-diem-mo-ho.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COMMITTED_JSON = path.join(ROOT, 'docs/di-bang/diem-mo-ho-xep-hang.json');
const COMMITTED_MD = path.join(ROOT, 'docs/di-bang/diem-mo-ho-xep-hang.md');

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

test('Đủ >= 16 chương, tách trọn 3 nhóm kết luận (CHƯA ĐỦ DỮ KIỆN / CHỐT KÈM GIẢ ĐỊNH / CHỐT), xếp giảm dần theo mã 8 số', () => {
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
  const md = taoBaoCaoMarkdown(kq);
  assert.equal(/%/.test(md), false, 'Báo cáo Markdown sinh động không được chứa ký hiệu phần trăm');
  assert.ok(md.includes(`${tq.soChuong} Chương`), 'Tiêu đề Markdown phải phản ánh động số chương');
});

test('Tệp docs/di-bang/diem-mo-ho-xep-hang.{json,md} hợp lệ nội tại, đủ 3 nhóm, 0 ký hiệu phần trăm và không kẹt chéo PR M-82', () => {
  assert.ok(fs.existsSync(COMMITTED_JSON), 'Phải có docs/di-bang/diem-mo-ho-xep-hang.json');
  assert.ok(fs.existsSync(COMMITTED_MD), 'Phải có docs/di-bang/diem-mo-ho-xep-hang.md');
  const saved = JSON.parse(fs.readFileSync(COMMITTED_JSON, 'utf8'));
  const tq = saved.tongQuan;
  assert.ok(tq && tq.soChuong >= 16, 'Tệp JSON phải phủ tối thiểu 16 chương');
  assert.equal(tq.soKetLuanLa, 0);
  assert.equal(tq.soChuaDuDuKien + tq.soChotKemGiaDinh + tq.soChot, tq.tongDiemMoHo);
  assert.equal(tq.doiChieu8501?.soDiemMoHo, 8);
  assert.equal(tq.doiChieu8501?.soMa8, 61);
  for (const nhomKl of BA_NHOM_KET_LUAN) {
    const arr = saved.theoKetLuan?.[nhomKl];
    assert.ok(Array.isArray(arr) && arr.length > 0);
    for (let i = 1; i < arr.length; i += 1) {
      assert.ok(arr[i].soMa8AnhHuong <= arr[i - 1].soMa8AnhHuong, `${nhomKl} trong JSON không xếp giảm dần`);
    }
  }
  const savedMd = fs.readFileSync(COMMITTED_MD, 'utf8');
  assert.equal(/%/.test(savedMd), false, 'docs/di-bang/diem-mo-ho-xep-hang.md không được chứa ký hiệu phần trăm');
});

test('CA THUẬN & CA NGƯỢC: kiemXepHangDiemMoHo PASS khi khớp bản sinh sống và FAIL khi tệp JSON/MD bị lệch', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-dmh-xh-'));
  try {
    const kq = xepHangDiemMoHo();
    const okJson = path.join(tmpDir, 'ok.json');
    const okMd = path.join(tmpDir, 'ok.md');
    fs.writeFileSync(okJson, JSON.stringify(kq, null, 2) + '\n', 'utf8');
    fs.writeFileSync(okMd, taoBaoCaoMarkdown(kq), 'utf8');
    const rOk = kiemXepHangDiemMoHo({ jsonPath: okJson, mdPath: okMd });
    assert.equal(rOk.ok, true, `Ca thuận phải PASS, nhận: ${rOk.loi.join(' | ')}`);

    const badJson = path.join(tmpDir, 'bad.json');
    const badMd = path.join(tmpDir, 'bad.md');
    fs.writeFileSync(badJson, '{"tongQuan":{}}\n', 'utf8');
    fs.writeFileSync(badMd, '# lech\n', 'utf8');
    const rBad = kiemXepHangDiemMoHo({ jsonPath: badJson, mdPath: badMd });
    assert.equal(rBad.ok, false, 'Ca ngược phải báo FAIL khi tệp JSON/MD lệch');
    assert.ok(rBad.loi.some((e) => e.includes('lệch')), 'Phải chỉ rõ lỗi lệch dữ liệu');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

console.log(`test-di-bang-diem-mo-ho: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
