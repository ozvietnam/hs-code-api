#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chayLoHauKiemToKhai } from './chay-lo-hau-kiem-to-khai.mjs';

const __filename = fileURLToPath(import.meta.url);
const GOC = path.resolve(path.dirname(__filename), '..');
const SCRIPT = path.join(GOC, 'scripts', 'chay-lo-hau-kiem-to-khai.mjs');
const KY_TU_CAM = String.fromCharCode(37);
const t0 = Date.now();
let dat = 0; let sai = 0;

function check(ten, dk, chiTiet = '') {
  if (dk) { dat += 1; console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`); }
  else { sai += 1; console.error(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`); }
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oz-hk-lo-'));
try {
  const vao = path.join(dir, 'vao.jsonl');
  const ra = path.join(dir, 'ra.jsonl');
  const tomTat = path.join(dir, 'tom-tat.json');

  const rGit = spawnSync(process.execPath, [SCRIPT, '--vao', path.join(GOC, 'scripts/danh-sach-test.txt'), '--ra', ra, '--tom-tat', tomTat], { encoding: 'utf8' });
  check('CL.01 Chặn đường dẫn nằm trong git ls-files', rGit.status !== 0 && /CAM_TEP_TRONG_GIT/.test(rGit.stderr || ''));

  const rExp = spawnSync(process.execPath, [SCRIPT, '--vao', path.join(GOC, 'data/oz-export/to-khai.jsonl'), '--ra', ra, '--tom-tat', tomTat], { encoding: 'utf8' });
  const rKho = spawnSync(process.execPath, [SCRIPT, '--vao', vao, '--ra', path.join(GOC, 'ra-tam.jsonl'), '--tom-tat', tomTat], { encoding: 'utf8' });
  check('CL.02 Chặn data/oz-export và tệp nằm trong thư mục kho', rExp.status !== 0 && rKho.status !== 0);

  const mau6 = [
    { stt: 1, ten: 'A', maDaKhai: '39269099', soDong: 5 },
    { stt: 2, ten: 'B', maDaKhai: '33049990', soDong: 4 },
    { stt: 3, ten: 'C', maDaKhai: '94054990', soDong: 2 },
    { stt: 4, ten: 'D', maDaKhai: '99999999', soDong: 3 },
    { stt: 5, ten: 'E', maDaKhai: '73064090', soDong: 6 },
    { stt: 6, ten: KY_TU_CAM, maDaKhai: '73181490', soDong: 8 },
  ];
  fs.writeFileSync(vao, mau6.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');

  const rCli = spawnSync(process.execPath, [SCRIPT, '--vao', vao, '--ra', ra, '--tom-tat', tomTat, '--co-lo', '3', '--song-song', '1'], { encoding: 'utf8' });
  const dongRa = fs.readFileSync(ra, 'utf8').trim().split(/\r?\n/).map((x) => JSON.parse(x));
  const tt1 = JSON.parse(fs.readFileSync(tomTat, 'utf8'));
  check(
    'CL.03 Chạy CLI chia 2 lô co-lo=3 trên 6 dòng os.tmpdir(), đủ trường tóm tắt và tẩy ký tự cấm',
    rCli.status === 0
      && dongRa.length === 6
      && tt1.tongDong === 6
      && tt1.soLoDaChay === 2
      && (tt1.soKhop + tt1.soLech + tt1.soThieuDuKien) === 6
      && typeof tt1.soUngVienTuDienChuan === 'number'
      && tt1.thoiGianMs >= 0
      && !/tenKhaiBao|maDaKhai/.test(fs.readFileSync(tomTat, 'utf8')),
    `lo=${tt1.soLoDaChay}, tong=${tt1.tongDong}`,
  );

  const giu3 = [
    { ...dongRa[0], o: 'KHOP', ungVienTuDienChuan: { maHsChot: '39269099' }, _giuNguyen: true },
    { ...dongRa[1], o: 'LECH' },
    { ...dongRa[2], o: 'THIEU_DU_KIEN' },
  ];
  fs.writeFileSync(ra, giu3.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');

  const tt2 = await chayLoHauKiemToKhai({ vao, ra, tomTat, coLo: 2, songSong: 1, tiepTuc: true });
  const dongRa2 = fs.readFileSync(ra, 'utf8').trim().split(/\r?\n/).map((x) => JSON.parse(x));
  const tapStt = new Set(dongRa2.map((x) => x.stt));
  check(
    'CL.04 Nối tiếp --tiep-tuc bỏ qua 3 stt đã xong, tổng hợp đúng KHOP/LECH/THIEU_DU_KIEN/ungVien',
    dongRa2.length === 6
      && tapStt.size === 6
      && dongRa2[0]._giuNguyen === true
      && tt2.tongDong === 6
      && tt2.soKhop === 1
      && tt2.soLech === 1
      && tt2.soThieuDuKien === 4
      && tt2.soUngVienTuDienChuan === 1
      && tt2.soDongBoQuaTiepTuc === 3
      && tt2.soDongMoiChay === 3
      && tt2.soLoDaChay === 2,
    `boQua=${tt2.soDongBoQuaTiepTuc}, moiChay=${tt2.soDongMoiChay}`,
  );

  const srcCli = fs.readFileSync(SCRIPT, 'utf8');
  const srcTest = fs.readFileSync(__filename, 'utf8');
  const ms = Date.now() - t0;
  const soDongCli = srcCli.trimEnd().split(/\r?\n/).length;
  const soDongTest = srcTest.trimEnd().split(/\r?\n/).length;
  check(
    'CL.05 Tuân thủ <= 120 dòng mỗi tệp, 0 ký tự phần trăm ASCII và chạy < 5 giây',
    soDongCli <= 120 && soDongTest <= 120 && ms < 5000
      && !srcCli.includes(KY_TU_CAM) && !srcTest.includes(KY_TU_CAM)
      && !fs.readFileSync(ra, 'utf8').includes(KY_TU_CAM)
      && !fs.readFileSync(tomTat, 'utf8').includes(KY_TU_CAM),
    `cli=${soDongCli}d, test=${soDongTest}d, ${ms}ms`,
  );
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`test-chay-lo-hau-kiem-to-khai: ${dat} passed, ${sai} failed`);
process.exit(sai === 0 ? 0 : 1);
