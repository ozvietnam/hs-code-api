// scripts/test-sinh-du-lieu-day-cau-mo-buoc-0.mjs — Kiểm thử tất định sinh dữ liệu câu mở Bước 0 hoiMoBuoc0 và chống lọt 1.815 ca (#3099).

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { khongDau } from './kiem-lot-bo-thu-3099.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const { moSoCa, nhanTraLoi, kiemBangChung } = require('../lib/tri-thuc/hoi-thoai');
const { chuCuaKhach } = require('../lib/tri-thuc/ghep-chuoi');
const { traLoiMoHinh } = require('../lib/tri-thuc/khach-gia-lap');

const STAMP = `${process.pid}-${Date.now()}`;
const DIR_1 = path.join(os.tmpdir(), `hs-cau-mo-t1-${STAMP}`);
const DIR_2 = path.join(os.tmpdir(), `hs-cau-mo-t2-${STAMP}`);
const DIR_CAM = path.join(GOC, `tmp-cam-cau-mo-${STAMP}`);

let daPass = 0;
let daFail = 0;

function kiem(ten, dieuKien, chiTiet = '') {
  if (dieuKien) {
    daPass += 1;
    console.log(`PASS: ${ten}`);
  } else {
    daFail += 1;
    console.error(`FAIL: ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

function sha256File(duongDan) {
  return crypto.createHash('sha256').update(fs.readFileSync(duongDan)).digest('hex');
}

function chayNode(args) {
  try {
    const stdout = execFileSync(process.execPath, args, {
      cwd: GOC,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { exit: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      exit: err.status ?? 1,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || ''),
    };
  }
}

try {
  // 1. Không dùng byte 0x25 trong tệp mã mới
  for (const rel of ['scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs', 'scripts/test-sinh-du-lieu-day-cau-mo-buoc-0.mjs']) {
    const buf = fs.readFileSync(path.join(GOC, rel));
    kiem(`${rel} không chứa byte ASCII 0x25`, !buf.includes(0x25));
  }

  // 2. Từ chối thiếu --ra hoặc --ra nằm trong repo
  const rThieu = chayNode(['scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs']);
  kiem('thiếu --ra thoát mã 2', rThieu.exit === 2, `exit=${rThieu.exit}`);

  const rCam = chayNode(['scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs', `--ra=${DIR_CAM}`]);
  kiem('từ chối ghi --ra bên trong repo với mã 2', rCam.exit === 2 && !fs.existsSync(DIR_CAM), `exit=${rCam.exit}`);

  // 3. Chạy 2 lần độc lập -> SHA-256 phải trùng khớp tuyệt đối
  const thamSo = [
    'scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs',
    '--gioi-han-tien-le=120',
    '--so-mau-am=40',
    '--json',
  ];
  const r1 = chayNode([...thamSo, `--ra=${DIR_1}`]);
  const r2 = chayNode([...thamSo, `--ra=${DIR_2}`]);
  kiem('chạy sinh câu mở Bước 0 2 lần đều thoát 0', r1.exit === 0 && r2.exit === 0, `e1=${r1.exit} e2=${r2.exit} ${r1.stderr} ${r2.stderr}`);

  const tepCanKiem = ['all.jsonl', 'train.jsonl', 'val.jsonl', 'holdout.jsonl', 'manifest.json'];
  const khopSha = tepCanKiem.every((f) => sha256File(path.join(DIR_1, f)) === sha256File(path.join(DIR_2, f)));
  kiem('hai lần chạy cho cùng SHA-256 trên toàn bộ JSONL và manifest.json', khopSha);

  // 4. Kiểm manifest, 0x25 trong manifest, và cấu trúc hợp đồng runtime
  const manifestBuf = fs.readFileSync(path.join(DIR_1, 'manifest.json'));
  kiem('manifest.json không chứa byte ASCII 0x25', !manifestBuf.includes(0x25));
  const manifest = JSON.parse(manifestBuf.toString('utf8'));
  const rows = fs.readFileSync(path.join(DIR_1, 'all.jsonl'), 'utf8')
    .split('\n')
    .filter((d) => d.trim())
    .map((d) => JSON.parse(d));

  kiem('tập sinh có đủ tien_le_tach, tien_le_day_du và mau_am_thieu_thong_tin',
    manifest.theoNguon.tien_le_tach > 0
    && manifest.theoNguon.tien_le_day_du > 0
    && manifest.theoNguon.mau_am_thieu_thong_tin === 40,
    JSON.stringify(manifest.theoNguon));
  kiem('có đủ cả hai loại đáp án CO_MO_TA và KHONG_RO và nhiều mẫu câu hỏi mở',
    manifest.theoDapAn.CO_MO_TA > 0
    && manifest.theoDapAn.KHONG_RO === 40
    && manifest.soMauCauHoiMoKhacNhau >= 3,
    JSON.stringify(manifest));
  kiem('tổng manifest khớp số dòng all.jsonl và tổng 3 phần',
    manifest.tongViDu === rows.length
    && manifest.theoPhan.train + manifest.theoPhan.val + manifest.theoPhan.holdout === rows.length);

  const phanTheoMoTa = new Map();
  let cauTrucOk = true;
  let chiTietLoi = '';

  for (const row of rows) {
    if (
      row.loaiCau !== 'BUOC_0_CAU_MO'
      || row.khoa !== 'hoiMoBuoc0'
      || row.cauMo !== true
      || !Array.isArray(row.luaChon)
      || row.luaChon.length !== 0
      || !Array.isArray(row.canCuCau)
      || row.canCuCau.length === 0
      || row.canCuCau.some((c) => typeof c !== 'string')
    ) {
      cauTrucOk = false;
      chiTietLoi = `sai khung câu mở ở ${row.id}`;
      break;
    }
    if (!['train', 'val', 'holdout'].includes(row.phan)) {
      cauTrucOk = false;
      chiTietLoi = `phan không hợp lệ ở ${row.id}`;
      break;
    }
    const mk = khongDau(row.moTa);
    if (phanTheoMoTa.has(mk) && phanTheoMoTa.get(mk) !== row.phan) {
      cauTrucOk = false;
      chiTietLoi = `rò moTa giữa các phần ở ${row.id}`;
      break;
    }
    phanTheoMoTa.set(mk, row.phan);

    // Kiểm tra tương thích 100 phan tram với traLoiMoHinh -> nhanTraLoi -> kiemBangChung -> chuCuaKhach
    const cau = {
      khoa: row.khoa,
      nguon: 'BUOC_0_CAU_MO',
      cauMo: true,
      noiDung: row.noiDung,
      luaChon: row.luaChon,
    };
    const kqMh = await traLoiMoHinh([cau], {
      hoSoThat: row.moTa,
      goiMoHinh: async () => JSON.stringify({
        traLoi: [{ khoa: row.khoa, giaTri: row.dapAn, trich: row.trich }],
      }),
    });
    const soCa = moSoCa({
      maLuot: row.id,
      kenh: 'ERP',
      nguoiTraLoi: 'KHACH_GIA_LAP',
      loiKhach: row.moDauKhach,
    });
    const soCaSau = nhanTraLoi(soCa, {
      loiKhach: kqMh.loiKhach,
      taiLieu: row.moTa,
      duKien: kqMh.duKien,
    });

    if (row.laDapAnAm === false) {
      if (!row.moTa.includes(row.trich) || row.trich.length < 12 || row.dapAn === 'KHONG_RO') {
        cauTrucOk = false;
        chiTietLoi = `trich/dapAn dương không hợp lệ ở ${row.id}`;
        break;
      }
      const dk = soCaSau.duKien.find((d) => d.khoa === 'hoiMoBuoc0');
      const kqBc = dk ? kiemBangChung(soCaSau, dk) : { hopLe: false };
      if (!dk || dk.giaTri !== 'DA_MO_TA' || !kqBc.hopLe) {
        cauTrucOk = false;
        chiTietLoi = `kiemBangChung không đạt ở ${row.id}: ${JSON.stringify(kqBc)}`;
        break;
      }
      const chuSau = chuCuaKhach(soCaSau);
      if (!chuSau || chuSau === row.moDauKhach || chuSau.length <= row.moDauKhach.length) {
        cauTrucOk = false;
        chiTietLoi = `chuCuaKhach không nhận được chữ mới từ câu mở ở ${row.id}`;
        break;
      }
    } else if (row.laDapAnAm === true) {
      if (row.dapAn !== 'KHONG_RO' || row.trich !== '' || kqMh.duKien[0]?.giaTri !== 'KHONG_RO') {
        cauTrucOk = false;
        chiTietLoi = `mẫu âm KHONG_RO không hợp lệ ở ${row.id}`;
        break;
      }
    } else {
      cauTrucOk = false;
      chiTietLoi = `thiếu laDapAnAm ở ${row.id}`;
      break;
    }
  }
  kiem('mọi bản ghi khớp hợp đồng traLoiMoHinh, kiemBangChung, chuCuaKhach và không rò split', cauTrucOk, chiTietLoi);

  // 5. Kiểm chống lọt bộ thử 1.815 ca phải đạt tongTrung === 0
  const rKiem = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_1}`, '--json']);
  const kqKiem = JSON.parse(rKiem.stdout || '{}');
  kiem('kiem-lot-bo-thu-3099 trả tongBoThu=1815, tongTrung=0, EXIT=0',
    rKiem.exit === 0 && kqKiem.tongBoThu === 1815 && kqKiem.tongTrung === 0,
    `exit=${rKiem.exit} ${rKiem.stdout}`);

  assert.equal(daFail, 0);
} finally {
  fs.rmSync(DIR_1, { recursive: true, force: true });
  fs.rmSync(DIR_2, { recursive: true, force: true });
  fs.rmSync(DIR_CAM, { recursive: true, force: true });
}

console.log(`=== ALL ${daPass} TESTS PASSED ===`);
