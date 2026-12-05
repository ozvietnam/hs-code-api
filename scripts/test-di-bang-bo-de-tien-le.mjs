#!/usr/bin/env node
/**
 * Bộ kiểm tự động cho scripts/di-bang/dung-bo-de-tien-le.mjs và docs/di-bang/bo-de-tien-le/ (M-83).
 *
 * Bảo đảm:
 *   1. Toàn bộ 16 tệp bộ đề trên đĩa và `nguon.json` hợp lệ nội tại (mã còn nút trong hs-tree,
 *      không trùng văn bản + mã, không lọt mã vào tenHang, đủ 16 chương khớp thống kê nguon.json).
 *   2. Phép dựng và `--kiem` khớp từng byte (chạy trực tiếp trên repo khi `data/precedents.json`
 *      cùng mã băm sha256 với `nguon.json`, và luôn chạy đầy đủ trên thư mục tạm).
 *   3. Ca ngược 1 (bắt buộc): xoá 1 dòng trong `85.jsonl` -> `--kiem` phải báo đỏ (exit !== 0).
 *   4. Ca ngược 2 (bắt buộc): thêm 1 ca mang mã đã bỏ (không có nút trong hs-tree) -> `--kiem` phải báo đỏ.
 *   5. Ca ngược 3: trùng `(nguon, maDung)` hoặc lọt `maDung` vào `tenHang` -> `--kiem` phải báo đỏ.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DANH_SACH_CHUONG,
  ghiBoDeTienLe,
  kiemTraNoiDungJsonl,
  tinhSha256TapTin,
} from './di-bang/dung-bo-de-tien-le.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts', 'di-bang', 'dung-bo-de-tien-le.mjs');
const DIR_BO_DE = path.join(ROOT, 'docs', 'di-bang', 'bo-de-tien-le');
const FILE_PRECEDENTS = path.join(ROOT, 'data', 'precedents.json');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  PASS ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL ${name}: ${err.message}`);
    failed++;
  }
}

function chayKiemCli(args) {
  try {
    const out = execFileSync(process.execPath, [SCRIPT, '--kiem', ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout: out, stderr: '' };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || ''),
    };
  }
}

function taoBanSaoTam() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bo-de-tien-le-'));
  ghiBoDeTienLe({ duongDanNguon: FILE_PRECEDENTS, dirOut: tmpDir });
  return tmpDir;
}

console.log('=== test-di-bang-bo-de-tien-le.mjs ===');

test('Ca 1: 16 tệp trên đĩa và nguon.json hợp lệ nội tại (không mã bỏ, không trùng)', () => {
  const nguonPath = path.join(DIR_BO_DE, 'nguon.json');
  assert.ok(fs.existsSync(nguonPath), 'Thiếu docs/di-bang/bo-de-tien-le/nguon.json');
  const meta = JSON.parse(fs.readFileSync(nguonPath, 'utf8'));
  assert.equal(meta.nguon, 'data/precedents.json');
  assert.match(meta.sha256, /^[0-9a-f]{64}$/, 'sha256 phải là 64 ký tự hex');
  assert.equal(meta.tongSoChuong, DANH_SACH_CHUONG.length);
  assert.equal(meta.chuong.length, DANH_SACH_CHUONG.length);

  let tongTho = 0;
  let tongSauLoc = 0;
  for (const muc of meta.chuong) {
    const tenTep = `${muc.chuong}.jsonl`;
    const duongDan = path.join(DIR_BO_DE, tenTep);
    assert.ok(fs.existsSync(duongDan), `Thiếu tệp ${tenTep}`);
    const noiDung = fs.readFileSync(duongDan, 'utf8');
    const kt = kiemTraNoiDungJsonl(noiDung, muc.chuong, tenTep);
    assert.equal(kt.loi.length, 0, `Lỗi nội tại ${tenTep}: ${kt.loi.join('; ')}`);
    assert.equal(kt.soDong, muc.soCaSauLoc, `Số dòng ${tenTep} lệch nguon.json`);
    tongTho += muc.soCaTho;
    tongSauLoc += muc.soCaSauLoc;
  }
  assert.equal(tongTho, meta.tongSoCaTho);
  assert.equal(tongSauLoc, meta.tongSoCaSauLoc);
  assert.ok(meta.tongSoCaSauLoc >= 900, 'Tổng số ca sau lọc 16 chương phải >= 900');
});

test('Ca 2: --kiem đối chiếu từng byte trên thư mục tạm (và trên repo khi sha256 khớp)', () => {
  const meta = JSON.parse(fs.readFileSync(path.join(DIR_BO_DE, 'nguon.json'), 'utf8'));
  const shaLive = tinhSha256TapTin(FILE_PRECEDENTS);
  if (shaLive === meta.sha256) {
    const resRepo = chayKiemCli([]);
    assert.equal(resRepo.status, 0, `--kiem trên repo phải PASS: ${resRepo.stderr}`);
    assert.match(resRepo.stdout, /PASS dung-bo-de-tien-le --kiem/);
  }

  const tmpDir = taoBanSaoTam();
  try {
    const resTmp = chayKiemCli(['--dir-out', tmpDir]);
    assert.equal(resTmp.status, 0, `--kiem trên thư mục tạm phải PASS: ${resTmp.stderr}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ca 3 (ngược): xoá một dòng trong 85.jsonl -> --kiem phải báo đỏ', () => {
  const tmpDir = taoBanSaoTam();
  try {
    const p85 = path.join(tmpDir, '85.jsonl');
    const lines = fs.readFileSync(p85, 'utf8').trimEnd().split('\n');
    assert.ok(lines.length > 10, '85.jsonl phải có nhiều hơn 10 dòng');
    lines.pop();
    fs.writeFileSync(p85, `${lines.join('\n')}\n`, 'utf8');

    const res = chayKiemCli(['--dir-out', tmpDir]);
    assert.notEqual(res.status, 0, 'Xoá 1 dòng trong 85.jsonl bắt buộc làm --kiem thất bại');
    assert.match(res.stderr, /85\.jsonl: lệch từng byte/, `Thông báo lỗi phải chỉ rõ 85.jsonl: ${res.stderr}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ca 4 (ngược): thêm một ca mang mã đã bỏ (không có nút trong hs-tree) -> --kiem phải báo đỏ', () => {
  const tmpDir = taoBanSaoTam();
  try {
    const p85 = path.join(tmpDir, '85.jsonl');
    const caMaBo = JSON.stringify({
      tenHang: 'Thiết bị điện tử thử nghiệm mang mã không còn trong biểu hiện hành',
      maDung: '85999999',
      nguon: '9999/TB-TCHQ',
      ketLuan: 'Ca ngược thử nghiệm mã đã bị bỏ khỏi biểu.',
    });
    fs.appendFileSync(p85, `${caMaBo}\n`, 'utf8');

    const res = chayKiemCli(['--dir-out', tmpDir]);
    assert.notEqual(res.status, 0, 'Thêm mã đã bỏ bắt buộc làm --kiem thất bại');
    assert.match(
      res.stderr,
      /85999999 không còn trong biểu hiện hành/,
      `Thông báo lỗi phải nêu mã 85999999 không còn trong biểu: ${res.stderr}`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ca 5 (ngược): trùng văn bản + mã hoặc mã nằm trong tenHang -> kiểm nội tại phải báo đỏ', () => {
  const dongHopLe = {
    tenHang: 'Lốp đặc chủng bằng cao su bơm hơi dùng cho xe tự đổ hạng nặng công trường',
    maDung: '401180',
    nguon: '1234/TB-TCHQ',
    ketLuan: 'Thuộc phân nhóm 4011.80.',
  };
  const dongTrung = {
    tenHang: 'Lốp cao su bơm hơi kích thước lớn chuyên dùng cho xe tự đổ hạng nặng',
    maDung: '401180',
    nguon: '1234/TB-TCHQ',
    ketLuan: 'Thuộc phân nhóm 4011.80.',
  };
  const ktTrung = kiemTraNoiDungJsonl(
    `${JSON.stringify(dongHopLe)}\n${JSON.stringify(dongTrung)}\n`,
    '40',
    '40.jsonl',
  );
  assert.ok(
    ktTrung.loi.some((l) => l.includes('trùng văn bản và mã')),
    `Phải bắt lỗi trùng văn bản + mã: ${ktTrung.loi.join('; ')}`,
  );

  const dongLotMa = {
    tenHang: 'Lốp đặc chủng bằng cao su mã số 4011.80 dùng cho xe tự đổ hạng nặng',
    maDung: '401180',
    nguon: '5678/TB-TCHQ',
    ketLuan: 'Thuộc phân nhóm 4011.80.',
  };
  const ktLotMa = kiemTraNoiDungJsonl(`${JSON.stringify(dongLotMa)}\n`, '40', '40.jsonl');
  assert.ok(
    ktLotMa.loi.some((l) => l.includes('xuất hiện ngay trong tenHang')),
    `Phải bắt lỗi lọt mã vào tenHang: ${ktLotMa.loi.join('; ')}`,
  );
});

console.log(`\nKết quả: ${passed} PASS, ${failed} FAIL`);
if (failed > 0) process.exit(1);
