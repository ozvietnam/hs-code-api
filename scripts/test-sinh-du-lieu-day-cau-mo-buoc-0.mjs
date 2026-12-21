import './test-isolate-data.mjs';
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
const { chuCuaKhach, NGUON_HOI_MO_BUOC_0 } = require('../lib/tri-thuc/ghep-chuoi');
const { traLoiMoHinh } = require('../lib/tri-thuc/khach-gia-lap');
const { napBoThu } = await import('./do-hoi-thoai.mjs');

const STAMP = `${process.pid}-${Date.now()}`;
const DIR_1 = path.join(os.tmpdir(), `hs-cau-mo-t1-${STAMP}`);
const DIR_2 = path.join(os.tmpdir(), `hs-cau-mo-t2-${STAMP}`);
const DIR_CAM = path.join(GOC, `tmp-cam-cau-mo-${STAMP}`);
const DIR_LEAK = path.join(os.tmpdir(), `hs-cau-mo-leak-${STAMP}`);
const DIR_FULL = path.join(os.tmpdir(), `hs-cau-mo-full-${STAMP}`);

const RE_DAU_PHU_THUOC_KIEM = /^(?:của|từ(?!\s+điển)|bằng|với|theo|để|cho|được|đã|chưa|không|có|dạng|loại|hình\s+(?:tròn|vuông|chữ\s*nhật|tam\s*giác|vương\s*miện|lục\s*giác|thang|ống)|kiểu|(?:bộ\s*phận|phụ\s*tùng|linh\s*kiện|sản\s*phẩm)(?!\s*$)(?!\s+(?:mới|chưa\s+rõ))|phù\s*hợp|thích\s*hợp|tăng\s*cường|hoạt\s*động|sử\s*dụng|dùng|trừ|kể\s*cả|bao\s*gồm|gồm|các|những|khối\s*lượng|trọng\s*lượng|công\s*suất|hàm\s*lượng|dung\s*tích|kích\s*thước|tốc\s*độ|điện\s*áp|tần\s*số|nhiệt\s*độ|chiều|đường\s*kính|dệt\s*kim|điều\s*khiển|ở|thu|làm|đóng|định\s*lượng|hàn|hợp\s*chất)(?![\p{L}\p{N}])/iu;
const MA_AM_CAM_HOI_QUY = new Set([
  'tax:59022020',
  'tax:44219120',
  'tax:48181000',
  'tax:48084000',
  'tax:40012910',
  'tax:39172923',
  'tax:44011100',
  'tax:44011200',
]);
const RE_AM_TRA_LOI_CONG_DUNG = /(?<![\p{L}\p{N}])(?:vệ\s*sinh|làm\s*mép\s*lốp|để\s*làm\s*diêm|đã\s*làm\s*chun|làm\s*nhăn|rập\s*nổi|đục\s*lỗ|tráng\s*cao\s*su|đã\s*được\s*làm\s*cứng|được\s*làm\s*khô)(?![\p{L}\p{N}])/iu;
const RE_AM_TRA_LOI_CHAT_LIEU = /(?<![\p{L}\p{N}])(?:từ\s*cây|từ\s*nhựa|từ\s*protein|lá\s*kim|cao\s*su|nhựa\s*amino)(?![\p{L}\p{N}])/iu;

function ngoacVaNhayCanBang(str) {
  const s = String(str || '');
  let dTron = 0;
  let dVuong = 0;
  let dCurly = 0;
  for (const ch of s) {
    if (ch === '(') dTron += 1;
    else if (ch === ')') { if (dTron === 0) return false; dTron -= 1; }
    else if (ch === '[') dVuong += 1;
    else if (ch === ']') { if (dVuong === 0) return false; dVuong -= 1; }
    else if (ch === '\u201c') dCurly += 1;
    else if (ch === '\u201d') { if (dCurly === 0) return false; dCurly -= 1; }
  }
  if (dTron !== 0 || dVuong !== 0 || dCurly !== 0) return false;
  const boInch = s.replace(/\d+(?:[.,]\d+)?\s*"/g, '');
  return ((boInch.match(/"/g) || []).length & 1) === 0;
}

function demCapRoJaccardCheoPhan(dsBanGhi, nguong = 0.65) {
  const tokTap = (s) => new Set(khongDau(s).split(/[^a-z0-9]+/).filter((x) => x.length >= 3));
  const tokRows = dsBanGhi.map((r) => ({ phan: r.phan, laDapAnAm: r.laDapAnAm, toks: tokTap(r.moTa) }));
  let soRoJaccard = 0;
  let soRoJaccardAm = 0;
  for (let i = 0; i < tokRows.length; i += 1) {
    const a = tokRows[i];
    for (let j = i + 1; j < tokRows.length; j += 1) {
      const b = tokRows[j];
      if (a.phan === b.phan) continue;
      let inter = 0;
      for (const w of a.toks) if (b.toks.has(w)) inter += 1;
      const u = a.toks.size + b.toks.size - inter;
      if (u > 0 && inter / u >= nguong) {
        soRoJaccard += 1;
        if (a.laDapAnAm || b.laDapAnAm) soRoJaccardAm += 1;
      }
    }
  }
  return { soRoJaccard, soRoJaccardAm };
}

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

function ngoacCanBang(str) {
  let dTron = 0;
  let dVuong = 0;
  for (const ch of String(str || '')) {
    if (ch === '(') dTron += 1;
    else if (ch === ')') { if (dTron === 0) return false; dTron -= 1; }
    else if (ch === '[') dVuong += 1;
    else if (ch === ']') { if (dVuong === 0) return false; dVuong -= 1; }
  }
  return dTron === 0 && dVuong === 0;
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
    '--gioi-han-tien-le=200',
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
    manifest.theoNguonDuLieu.tien_le_tach > 0
    && manifest.theoNguonDuLieu.tien_le_day_du > 0
    && manifest.theoNguonDuLieu.mau_am_thieu_thong_tin === 40,
    JSON.stringify(manifest.theoNguonDuLieu));
  kiem('có đủ cả hai loại đáp án CO_MO_TA và KHONG_RO và nhiều mẫu câu hỏi mở',
    manifest.theoDapAn.CO_MO_TA > 0
    && manifest.theoDapAn.KHONG_RO === 40
    && manifest.soMauCauHoiMoKhacNhau >= 3,
    JSON.stringify(manifest));
  kiem('tổng manifest khớp số dòng all.jsonl và tổng 3 phần',
    manifest.tongViDu === rows.length
    && manifest.theoPhan.train + manifest.theoPhan.val + manifest.theoPhan.holdout === rows.length);

  const phanTheoNguonId = new Map();
  const phanTheoMoTa = new Map();
  const phanTheoDapAn = new Map();
  const phanTheoTrich = new Map();
  const moDauAmSet = new Set();
  const cauAmSet = new Set();
  const phanAmSet = new Set();
  let soStubGia = 0;
  let soTienToToKhai = 0;
  let soTrichGachDai = 0;
  let cauTrucOk = true;
  let chiTietLoi = '';

  for (const row of rows) {
    if (
      row.nguon !== NGUON_HOI_MO_BUOC_0
      || row.loaiCau !== 'DU_KIEN'
      || row.khoa !== 'hoiMoBuoc0'
      || row.cauMo !== true
      || !Array.isArray(row.luaChon)
      || row.luaChon.length !== 0
      || !Array.isArray(row.canCuCau)
      || row.canCuCau.length === 0
      || row.canCuCau.some((c) => !(typeof c === 'string' || (c && typeof c.idCau === 'string')))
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
    const dk = khongDau(row.dapAn);
    const tk = khongDau(row.trich);
    if (phanTheoNguonId.has(row.nguonId) && phanTheoNguonId.get(row.nguonId) !== row.phan) {
      cauTrucOk = false;
      chiTietLoi = `rò nguonId ${row.nguonId} giữa các phần`;
      break;
    }
    phanTheoNguonId.set(row.nguonId, row.phan);
    if (phanTheoMoTa.has(mk) && phanTheoMoTa.get(mk) !== row.phan) {
      cauTrucOk = false;
      chiTietLoi = `rò moTa giữa các phần ở ${row.id}`;
      break;
    }
    phanTheoMoTa.set(mk, row.phan);
    if (!row.laDapAnAm) {
      if (/^tờ khai hải quan\b/iu.test(row.moDauKhach) || /^tờ khai hải quan\b/iu.test(row.dapAn)) {
        soTienToToKhai += 1;
      }
      if (/[,;:\-–—]\s*$/u.test(row.trich)) {
        soTrichGachDai += 1;
      }
      if (phanTheoDapAn.has(dk) && phanTheoDapAn.get(dk) !== row.phan) {
        cauTrucOk = false;
        chiTietLoi = `rò dapAn giữa các phần ở ${row.id}`;
        break;
      }
      phanTheoDapAn.set(dk, row.phan);
      if (phanTheoTrich.has(tk) && phanTheoTrich.get(tk) !== row.phan) {
        cauTrucOk = false;
        chiTietLoi = `rò trich giữa các phần ở ${row.id}`;
        break;
      }
      phanTheoTrich.set(tk, row.phan);
      if (!ngoacCanBang(row.trich) || !ngoacCanBang(row.dapAn)) {
        cauTrucOk = false;
        chiTietLoi = `ngoặc chưa đóng trong trich/dapAn ở ${row.id}`;
        break;
      }
      const posTr = row.moTa.indexOf(row.trich);
      if (
        posTr >= 0
        && (
          (/\d$/.test(row.trich) && /^\.\d/.test(row.moTa.slice(posTr + row.trich.length, posTr + row.trich.length + 2)))
          || (/^\d/.test(row.trich) && /\d\.$/.test(row.moTa.slice(Math.max(0, posTr - 2), posTr)))
        )
      ) {
        cauTrucOk = false;
        chiTietLoi = `cắt đứt số thập phân trong trich ở ${row.id}: ${row.trich}`;
        break;
      }
    } else {
      if (String(row.nguonId || '').startsWith('stub:') || /^(?:Mục hàng mã SP-|Lô đối chiếu ĐC-)/.test(row.moTa)) {
        soStubGia += 1;
      }
      moDauAmSet.add(row.moDauKhach);
      cauAmSet.add(row.noiDung);
      phanAmSet.add(row.phan);
    }

    // Kiểm tra tương thích với traLoiMoHinh -> nhanTraLoi -> kiemBangChung -> chuCuaKhach
    const cau = {
      khoa: row.khoa,
      nguon: row.nguon,
      loaiCau: row.loaiCau,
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
      if (!row.moTa.includes(row.trich) || row.trich.length < 15 || row.dapAn === 'KHONG_RO') {
        cauTrucOk = false;
        chiTietLoi = `trich/dapAn dương không hợp lệ ở ${row.id}`;
        break;
      }
      const dkItem = soCaSau.duKien.find((d) => d.khoa === 'hoiMoBuoc0');
      const kqBc = dkItem ? kiemBangChung(soCaSau, dkItem) : { hopLe: false };
      if (!dkItem || dkItem.giaTri !== 'DA_MO_TA' || !kqBc.hopLe) {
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
  kiem('không còn mẫu âm bịa từ khuôn stub: và mẫu âm dùng nhiều câu mở / nhiều câu hỏi',
    soStubGia === 0 && moDauAmSet.size >= 4 && cauAmSet.size >= 2 && phanAmSet.size >= 2,
    `soStubGia=${soStubGia} moDauAm=${moDauAmSet.size} cauAm=${cauAmSet.size} phanAm=${phanAmSet.size}`);
  kiem('không còn tiền tố tờ khai hải quan và không còn trich kết thúc bằng dấu gạch/chấm câu treo',
    soTienToToKhai === 0 && soTrichGachDai === 0,
    `soTienToToKhai=${soTienToToKhai} soTrichGachDai=${soTrichGachDai}`);

  // Kiểm không rò Jaccard >= 0.65 giữa MỌI cặp chéo phần (train / val / holdout) cho CẢ mẫu dương và mẫu âm
  const { soRoJaccard, soRoJaccardAm } = demCapRoJaccardCheoPhan(rows, 0.65);
  kiem('không rò tương đồng Jaccard >= 0.65 chéo phần cho cả mẫu dương và mẫu âm',
    soRoJaccard === 0 && soRoJaccardAm === 0,
    `soRoJaccard=${soRoJaccard} soRoJaccardAm=${soRoJaccardAm}`);

  // 4b. Chạy sinh FULL (không giới hạn --gioi-han-tien-le hay --so-mau-am) và kiểm hồi quy trên toàn bộ tập sinh đầy đủ
  const rFull = chayNode(['scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs', '--json', `--ra=${DIR_FULL}`]);
  kiem('sinh FULL toàn tập thoát 0', rFull.exit === 0, `exit=${rFull.exit} ${rFull.stderr}`);
  const fullRows = fs.readFileSync(path.join(DIR_FULL, 'all.jsonl'), 'utf8')
    .split('\n')
    .filter((d) => d.trim())
    .map((d) => JSON.parse(d));
  const fullAm = fullRows.filter((r) => r.laDapAnAm);
  const fullSoDauPhuThuoc = fullRows.filter(
    (r) => (r.laDapAnAm || r.nguonDuLieu === 'tien_le_day_du') && RE_DAU_PHU_THUOC_KIEM.test(r.moDauKhach),
  );
  const fullSoNgoacNhayLoi = fullRows.filter((r) => !ngoacVaNhayCanBang(r.moDauKhach) || !ngoacVaNhayCanBang(r.dapAn) || !ngoacVaNhayCanBang(r.trich));
  const fullSoAmHoiQuySai = fullAm.filter((r) => (
    MA_AM_CAM_HOI_QUY.has(r.nguonId)
    || ['Từ tre', 'Để đúc', 'Có dải', 'Vải "vòng', 'Metanol (rượu', 'Malonylurea (axit'].includes(r.moDauKhach)
    || (r.noiDung.includes('công dụng') && RE_AM_TRA_LOI_CONG_DUNG.test(r.moTa))
    || (r.noiDung.includes('chất liệu') && RE_AM_TRA_LOI_CHAT_LIEU.test(r.moTa))
  ));
  const fullJaccard = demCapRoJaccardCheoPhan(fullRows, 0.65);
  const fullToKhai = fullRows.filter((r) => /^tờ khai hải quan(?![\p{L}\p{N}])/iu.test(r.moDauKhach) || /^tờ khai hải quan(?![\p{L}\p{N}])/iu.test(r.dapAn));
  const fullTrichDash = fullRows.filter((r) => !r.laDapAnAm && /[,;:\-–—]\s*$/u.test(r.trich));
  kiem('tập FULL có 0 moDauKhach cụt phụ thuộc, 0 ngoặc/nháy lẻ, 0 ca âm hồi quy sai và 0 rò Jaccard >= 0.65',
    fullAm.length >= 100
    && fullSoDauPhuThuoc.length === 0
    && fullSoNgoacNhayLoi.length === 0
    && fullSoAmHoiQuySai.length === 0
    && fullToKhai.length === 0
    && fullTrichDash.length === 0
    && fullJaccard.soRoJaccard === 0
    && fullJaccard.soRoJaccardAm === 0,
    `fullAm=${fullAm.length} dauPhu=${fullSoDauPhuThuoc.length} ngoac=${fullSoNgoacNhayLoi.length} `
    + `amSai=${fullSoAmHoiQuySai.map((x) => `${x.nguonId}:${x.moDauKhach}`).join(',')} `
    + `toKhai=${fullToKhai.length} dash=${fullTrichDash.length} jacc=${JSON.stringify(fullJaccard)}`);

  // 5. Kiểm chống lọt bộ thử 1.815 ca phải đạt tongTrung === 0 + gài ca ngược bắt lọt EXIT=1
  const rKiem = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_1}`, '--json']);
  const kqKiem = JSON.parse(rKiem.stdout || '{}');
  kiem('kiem-lot-bo-thu-3099 trả tongBoThu=1815, tongTrung=0, EXIT=0',
    rKiem.exit === 0 && kqKiem.tongBoThu === 1815 && kqKiem.tongTrung === 0,
    `exit=${rKiem.exit} ${rKiem.stdout}`);

  const { ds: boThu } = napBoThu('thu-sach-hai-phan', 1, 5);
  fs.mkdirSync(DIR_LEAK, { recursive: true });
  fs.writeFileSync(
    path.join(DIR_LEAK, 'all.jsonl'),
    `${JSON.stringify({ id: `leak:${boThu[0].id}`, nguonId: boThu[0].id, moTa: boThu[0].ten })}\n`,
    'utf8',
  );
  const rLot = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_LEAK}`, '--json']);
  kiem('ca ngược gài lọt thu-sach-hai-phan bị bắt với EXIT=1', rLot.exit === 1, `exit=${rLot.exit}`);

  assert.equal(daFail, 0);
} finally {
  fs.rmSync(DIR_1, { recursive: true, force: true });
  fs.rmSync(DIR_2, { recursive: true, force: true });
  fs.rmSync(DIR_CAM, { recursive: true, force: true });
  fs.rmSync(DIR_LEAK, { recursive: true, force: true });
  fs.rmSync(DIR_FULL, { recursive: true, force: true });
}

console.log(`=== ALL ${daPass} TESTS PASSED ===`);
