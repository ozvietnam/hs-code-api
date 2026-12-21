import './test-isolate-data.mjs';
// scripts/test-sinh-du-lieu-day-cay-bieu.mjs — Kiểm thử tất định sinh dữ liệu CAY_BIEU và chống lọt bộ thử 1.815 ca (#3099).

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { khongDau, xayChiMucBoThu3099 } from './kiem-lot-bo-thu-3099.mjs';
import {
  RE_LOI_CHUA_TACH,
  lamSachMoTaTienLe,
  thuThapUngVienTienLe,
  ganPhanTheoCumNhom,
} from './sinh-du-lieu-day-cay-bieu.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const { laConChauBieu } = require('../lib/tri-thuc/bac-bieu');
const {
  nutTuKhoaChonDuoi,
  timNhanhDanToi,
  GIA_TRI_LOI_THOAT_CAY_BIEU,
  NHAN_LOI_THOAT_CAY_BIEU,
} = require('../lib/tri-thuc/bo-di-bac/cay-va-vet');
const { traLoiTienTri } = require('../lib/tri-thuc/khach-gia-lap');

const STAMP = `${process.pid}-${Date.now()}`;
const DIR_1 = path.join(os.tmpdir(), `hs-cay-bieu-t1-${STAMP}`);
const DIR_2 = path.join(os.tmpdir(), `hs-cay-bieu-t2-${STAMP}`);
const DIR_CAM = path.join(GOC, `tmp-cam-cay-bieu-${STAMP}`);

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
  for (const rel of ['scripts/sinh-du-lieu-day-cay-bieu.mjs', 'scripts/test-sinh-du-lieu-day-cay-bieu.mjs']) {
    const buf = fs.readFileSync(path.join(GOC, rel));
    kiem(`${rel} không chứa byte ASCII 0x25`, !buf.includes(0x25));
  }

  // 2. Từ chối thiếu --ra hoặc --ra nằm trong repo
  const rThieu = chayNode(['scripts/sinh-du-lieu-day-cay-bieu.mjs']);
  kiem('thiếu --ra thoát mã 2', rThieu.exit === 2, `exit=${rThieu.exit}`);

  const rCam = chayNode(['scripts/sinh-du-lieu-day-cay-bieu.mjs', `--ra=${DIR_CAM}`]);
  kiem('từ chối ghi --ra bên trong repo với mã 2', rCam.exit === 2 && !fs.existsSync(DIR_CAM), `exit=${rCam.exit}`);

  // 3. Chạy 2 lần độc lập -> SHA-256 phải trùng khớp 100 phan tram
  const thamSo = [
    'scripts/sinh-du-lieu-day-cay-bieu.mjs',
    '--gioi-han-bieu=80',
    '--gioi-han-tien-le=40',
    '--mau-am-moi-ca=2',
    '--json',
  ];
  const r1 = chayNode([...thamSo, `--ra=${DIR_1}`]);
  const r2 = chayNode([...thamSo, `--ra=${DIR_2}`]);
  kiem('chạy sinh CAY_BIEU 2 lần đều thoát 0', r1.exit === 0 && r2.exit === 0, `e1=${r1.exit} e2=${r2.exit} ${r1.stderr} ${r2.stderr}`);

  const tepCanKiem = ['all.jsonl', 'train.jsonl', 'val.jsonl', 'holdout.jsonl', 'manifest.json'];
  const khopSha = tepCanKiem.every((f) => sha256File(path.join(DIR_1, f)) === sha256File(path.join(DIR_2, f)));
  kiem('hai lần chạy cho cùng SHA-256 trên toàn bộ JSONL và manifest.json', khopSha);

  // 4. Kiểm cấu trúc manifest và hợp đồng từng bản ghi CAY_BIEU
  const manifestBuf = fs.readFileSync(path.join(DIR_1, 'manifest.json'));
  kiem('manifest.json không chứa byte ASCII 0x25', !manifestBuf.includes(0x25));
  const manifest = JSON.parse(manifestBuf.toString('utf8'));
  const rows = fs.readFileSync(path.join(DIR_1, 'all.jsonl'), 'utf8')
    .split('\n')
    .filter((d) => d.trim())
    .map((d) => JSON.parse(d));

  kiem('tập sinh có đủ bieu_thue và tien_le',
    manifest.theoNguon.bieu_thue > 0 && manifest.theoNguon.tien_le > 0,
    JSON.stringify(manifest.theoNguon));
  kiem('có đủ đáp án dương CHON_NHANH và đáp án âm D2 KHONG_MUC_NAO_DUNG',
    manifest.theoDapAn.CHON_NHANH > 0 && manifest.theoDapAn[GIA_TRI_LOI_THOAT_CAY_BIEU] > 0,
    JSON.stringify(manifest.theoDapAn));
  kiem('có đủ cả hai loại âm D2 NHANH_KHAC và NHOM_KHAC',
    manifest.theoLoaiMauAm.NHANH_KHAC > 0 && manifest.theoLoaiMauAm.NHOM_KHAC > 0,
    JSON.stringify(manifest.theoLoaiMauAm));
  kiem('có đủ nút bậc 4 và bậc 6+ trong cây biểu',
    (manifest.theoBacNut['4'] || 0) > 0 && ((manifest.theoBacNut['6'] || 0) + (manifest.theoBacNut['7'] || 0)) > 0,
    JSON.stringify(manifest.theoBacNut));
  kiem('tổng manifest khớp số dòng all.jsonl và tổng 3 phần',
    manifest.chiaPhanTheo === 'cum_nhomDung'
    && manifest.tongViDu === rows.length
    && manifest.theoPhan.train + manifest.theoPhan.val + manifest.theoPhan.holdout === rows.length
    && manifest.theoPhan.train > 0
    && manifest.theoPhan.val > 0
    && manifest.theoPhan.holdout > 0,
    JSON.stringify({ chiaPhanTheo: manifest.chiaPhanTheo, theoPhan: manifest.theoPhan }));

  const phanTheoMoTa = new Map();
  const phanTheoNhomDung = new Map();
  const dapAnTheoCapMoTaNut = new Map();
  const nutDapAnTrain = new Set();
  const moTaTrainTheoNhom = new Map();
  const moTaHoldoutTheoNhom = new Map();
  let cauTrucOk = true;
  let chiTietLoi = '';
  let soKhopTienTri = 0;
  let soGiuChoLot = 0;
  let soTienToToKhaiLot = 0;

  for (const row of rows) {
    if (RE_LOI_CHUA_TACH.test(row.moTa)) soGiuChoLot += 1;
    if (/^[-\s•–—]*tờ khai hải quan\s*:/iu.test(row.moTa)) soTienToToKhaiLot += 1;
    if (row.loaiCau !== 'CAY_BIEU' || !/^\d{8}$/.test(row.maDung) || row.maDung.startsWith('98')) {
      cauTrucOk = false;
      chiTietLoi = `maDung/loaiCau không hợp lệ ở ${row.id}`;
      break;
    }
    if (row.nhomDung !== row.maDung.slice(0, 4)) {
      cauTrucOk = false;
      chiTietLoi = `nhomDung lệch maDung ở ${row.id}`;
      break;
    }
    if (!['train', 'val', 'holdout'].includes(row.phan)) {
      cauTrucOk = false;
      chiTietLoi = `phan không hợp lệ ở ${row.id}`;
      break;
    }
    if (phanTheoNhomDung.has(row.nhomDung) && phanTheoNhomDung.get(row.nhomDung) !== row.phan) {
      cauTrucOk = false;
      chiTietLoi = `rò nhomDung ${row.nhomDung} giữa các phần ở ${row.id}`;
      break;
    }
    phanTheoNhomDung.set(row.nhomDung, row.phan);
    const mk = khongDau(row.moTa);
    if (phanTheoMoTa.has(mk) && phanTheoMoTa.get(mk) !== row.phan) {
      cauTrucOk = false;
      chiTietLoi = `rò moTa giữa các phần ở ${row.id}`;
      break;
    }
    phanTheoMoTa.set(mk, row.phan);
    if (!row.laDapAnAm && row.phan === 'train') {
      nutDapAnTrain.add(`${row.nut}|${row.dapAn}`);
    }
    if (row.phan === 'train') {
      if (!moTaTrainTheoNhom.has(row.nhomDung)) moTaTrainTheoNhom.set(row.nhomDung, new Set());
      moTaTrainTheoNhom.get(row.nhomDung).add(mk);
    } else if (row.phan === 'holdout') {
      if (!moTaHoldoutTheoNhom.has(row.nhomDung)) moTaHoldoutTheoNhom.set(row.nhomDung, new Set());
      moTaHoldoutTheoNhom.get(row.nhomDung).add(mk);
    }
    const capKey = `${mk}|${row.nut}`;
    if (dapAnTheoCapMoTaNut.has(capKey) && dapAnTheoCapMoTaNut.get(capKey) !== row.dapAn) {
      cauTrucOk = false;
      chiTietLoi = `mâu thuẫn dapAn cho cùng (moTa, nut) ở ${row.id}`;
      break;
    }
    dapAnTheoCapMoTaNut.set(capKey, row.dapAn);

    if (!String(row.khoa || '').startsWith('chon_duoi_bieu_') || nutTuKhoaChonDuoi(row.khoa) !== row.nut) {
      cauTrucOk = false;
      chiTietLoi = `khoa không khớp nut ở ${row.id}: ${row.khoa} vs ${row.nut}`;
      break;
    }
    if (!Array.isArray(row.luaChon) || row.luaChon.length < 3) {
      cauTrucOk = false;
      chiTietLoi = `luaChon quá ít ở ${row.id}`;
      break;
    }
    const cuoi = row.luaChon[row.luaChon.length - 1];
    if (!cuoi || cuoi.value !== GIA_TRI_LOI_THOAT_CAY_BIEU || cuoi.labelVi !== NHAN_LOI_THOAT_CAY_BIEU || cuoi.phuDinhNhanh !== true) {
      cauTrucOk = false;
      chiTietLoi = `thiếu lựa chọn D2 cuối ở ${row.id}`;
      break;
    }
    if (!row.luaChon.some((o) => o.value === row.dapAn)) {
      cauTrucOk = false;
      chiTietLoi = `dapAn không nằm trong luaChon ở ${row.id}`;
      break;
    }

    const ansMay = timNhanhDanToi(row.luaChon.map((o) => ({ id: o.value })), row.maDung);
    if (row.laDapAnAm === false) {
      if (row.dapAn === GIA_TRI_LOI_THOAT_CAY_BIEU || row.loaiMauAm !== null || ansMay !== row.dapAn) {
        cauTrucOk = false;
        chiTietLoi = `mẫu dương sai dapAn ở ${row.id}: got=${row.dapAn} expected=${ansMay}`;
        break;
      }
    } else if (row.laDapAnAm === true) {
      if (
        row.dapAn !== GIA_TRI_LOI_THOAT_CAY_BIEU
        || !['NHANH_KHAC', 'NHOM_KHAC'].includes(row.loaiMauAm)
        || ansMay !== null
        || laConChauBieu(row.nut, `bieu:${row.maDung}`)
      ) {
        cauTrucOk = false;
        chiTietLoi = `mẫu âm D2 không sạch ở ${row.id}: ansMay=${ansMay}`;
        break;
      }
    } else {
      cauTrucOk = false;
      chiTietLoi = `thiếu boolean laDapAnAm ở ${row.id}`;
      break;
    }

    // Đối chiếu toàn bộ với traLoiTienTri của khach-gia-lap.js
    const kqTt = traLoiTienTri(
      [{ khoa: row.khoa, noiDung: row.noiDung, luaChon: row.luaChon }],
      { maDung: row.maDung, moTaDayDu: row.moTa },
    );
    if (!kqTt.duKien[0] || kqTt.duKien[0].giaTri !== row.dapAn) {
      cauTrucOk = false;
      chiTietLoi = `traLoiTienTri lệch dapAn ở ${row.id}: got=${kqTt.duKien[0]?.giaTri} expected=${row.dapAn}`;
      break;
    }
    soKhopTienTri += 1;
  }
  kiem('mọi bản ghi khớp hợp đồng CAY_BIEU, D2, không rò split và khớp traLoiTienTri', cauTrucOk, chiTietLoi);

  // 5. Độc lập theo cụm nhóm giữa train/val/holdout và sạch mô tả giữ chỗ / tiền tố tờ khai
  const soCapNutDapAnTrung = rows.filter(
    (r) => r.phan === 'holdout' && !r.laDapAnAm && nutDapAnTrain.has(`${r.nut}|${r.dapAn}`),
  ).length;
  let soCumNhomTrungTrainHold = 0;
  for (const h4 of moTaHoldoutTheoNhom.keys()) {
    if (moTaTrainTheoNhom.has(h4)) soCumNhomTrungTrainHold += 1;
  }
  kiem('độc lập theo cụm nhomDung: 0 nhóm đụng giữa các phần và 0 cặp dương (nut, dapAn) trùng train vs holdout',
    soCumNhomTrungTrainHold === 0 && soCapNutDapAnTrung === 0,
    `soCumNhomTrungTrainHold=${soCumNhomTrungTrainHold} soCapNutDapAnTrung=${soCapNutDapAnTrung}`);
  kiem('không lọt mô tả giữ chỗ RE_LOI_CHUA_TACH và không còn tiền tố tờ khai hải quan',
    soGiuChoLot === 0 && soTienToToKhaiLot === 0,
    `soGiuChoLot=${soGiuChoLot} soTienToToKhaiLot=${soTienToToKhaiLot}`);

  // 6. Ca âm đơn vị: thuThapUngVienTienLe loại bỏ mô tả giữ chỗ và làm sạch tiền tố tờ khai hải quan
  const chiMucBoThu = xayChiMucBoThu3099();
  const taxGia = { 39032090: { hs: '39032090' } };
  const tienLeGia = {
    39032090: [
      {
        tbTchqNumber: '1651/TB-TCHQ',
        sourceType: 'TB-TCHQ',
        country: 'VN',
        productName: 'Hàng hóa theo Thông báo 1651/TB-TCHQ — chưa tách được mô tả chi tiết từ văn bản',
      },
      {
        tbTchqNumber: '1651/TB-TCHQ',
        sourceType: 'TB-TCHQ',
        country: 'VN',
        productName: 'Mẫu thử chưa có dữ liệu mô tả chi tiết kèm phụ lục',
      },
      {
        tbTchqNumber: '1651/TB-TCHQ',
        sourceType: 'TB-TCHQ',
        country: 'VN',
        productName: '- tờ khai hải quan: Hạt nhựa đồng trùng hợp styren-acrylonitril dạng nguyên sinh',
      },
    ],
  };
  const uvTestTienLe = thuThapUngVienTienLe(taxGia, tienLeGia, chiMucBoThu);
  kiem('thuThapUngVienTienLe loại mô tả giữ chỗ (ca âm) và làm sạch tiền tố tờ khai hải quan',
    uvTestTienLe.length === 1
    && uvTestTienLe[0].moTa === 'Hạt nhựa đồng trùng hợp styren-acrylonitril dạng nguyên sinh'
    && lamSachMoTaTienLe('tờ khai hải quan: Vải dệt thoi từ sợi bông') === 'Vải dệt thoi từ sợi bông',
    JSON.stringify(uvTestTienLe));

  const phanCum = ganPhanTheoCumNhom([
    { nhomDung: '8413', canonicalKey: 'may bom ly tam loai a' },
    { nhomDung: '8413', canonicalKey: 'may bom ly tam loai b khac han' },
    { nhomDung: '8414', canonicalKey: 'may bom ly tam loai b khac han' },
    { nhomDung: '8504', canonicalKey: 'bien ap kho cong suat lon' },
  ]);
  kiem('ganPhanTheoCumNhom gom cùng phần các mã chung nhomDung và các dòng chung canonicalKey',
    phanCum.get(0) === phanCum.get(1) && phanCum.get(1) === phanCum.get(2) && phanCum.size === 4,
    JSON.stringify([...phanCum.entries()]));

  // 7. Kiểm chống lọt bộ thử 1.815 ca phải đạt tongTrung === 0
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

console.log(`test-sinh-du-lieu-day-cay-bieu: ${daPass} passed, ${daFail} failed`);
console.log(`=== ALL ${daPass} TESTS PASSED ===`);
