#!/usr/bin/env node
// scripts/test-sinh-du-lieu-day-nhan-dang-nhom.mjs — Kiểm thử tất định sinh dữ liệu G10 và chống lọt bộ thử 1.815 ca (#3099).
// Chỉ ghi vào thư mục tạm ngoài repo rồi dọn sạch. Không dùng ký tự phần trăm ASCII.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { napBoThu } from './do-hoi-thoai.mjs';
import { khongDau } from './kiem-lot-bo-thu-3099.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

const DIR_1 = '/tmp/test-3099-ds-1';
const DIR_2 = '/tmp/test-3099-ds-2';
const DIR_LEAK = '/tmp/test-3099-ds-leak';

let dat = 0;
let hong = 0;
function kiem(ten, dk, chiTiet = '') {
  if (dk) {
    dat += 1;
    console.log(`PASS ${ten}`);
  } else {
    hong += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
  return Boolean(dk);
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
      exit: typeof err.status === 'number' ? err.status : 1,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || ''),
    };
  }
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function donSach() {
  for (const d of [DIR_1, DIR_2, DIR_LEAK]) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* bỏ qua */ }
  }
}

try {
  donSach();

  // 1. Từ chối --ra trong repo với mã thoát 2
  const rThieu = chayNode(['scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs']);
  kiem('thiếu --ra thoát mã 2', rThieu.exit === 2, `exit=${rThieu.exit}`);

  for (const duongDanCam of ['data/tmp-3099', 'scripts/tmp-3099', '.']) {
    const rCam = chayNode(['scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs', `--ra=${duongDanCam}`]);
    kiem(`từ chối --ra trong repo (${duongDanCam}) với mã 2`, rCam.exit === 2, `exit=${rCam.exit}`);
  }

  // 2. Sinh hai lần độc lập với giới hạn nhỏ (<10s)
  const thamSo = [
    'scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs',
    '--gioi-han-tien-le=25',
    '--gioi-han-bieu=25',
    '--gioi-han-so-tay=25',
    '--json',
  ];
  const r1 = chayNode([...thamSo, `--ra=${DIR_1}`]);
  const r2 = chayNode([...thamSo, `--ra=${DIR_2}`]);
  kiem('chạy sinh dữ liệu lần 1 và 2 đều thoát 0', r1.exit === 0 && r2.exit === 0, `e1=${r1.exit} e2=${r2.exit} ${r1.stderr}`);

  const tepCanKiem = ['all.jsonl', 'train.jsonl', 'val.jsonl', 'holdout.jsonl', 'manifest.json'];
  const khopSha = tepCanKiem.every((f) => sha256File(path.join(DIR_1, f)) === sha256File(path.join(DIR_2, f)));
  kiem('hai lần chạy cho cùng SHA-256 trên toàn bộ JSONL và manifest.json', khopSha);

  // 3. Kiểm cấu trúc manifest, nhãn G10, không rò giữa các phần
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR_1, 'manifest.json'), 'utf8'));
  const rows = fs.readFileSync(path.join(DIR_1, 'all.jsonl'), 'utf8')
    .split('\n')
    .filter((d) => d.trim())
    .map((d) => JSON.parse(d));

  kiem('tập sinh ra có đủ 3 nguồn tien_le, bieu_thue, so_tay',
    manifest.theoNguon.tien_le > 0 && manifest.theoNguon.bieu_thue > 0 && manifest.theoNguon.so_tay > 0,
    JSON.stringify(manifest.theoNguon));
  kiem('có đủ cả hai loại đáp án NHOM_* và KHONG_MO_TA_NAO',
    manifest.theoDapAn.NHOM > 0 && manifest.theoDapAn.KHONG_MO_TA_NAO > 0,
    JSON.stringify(manifest.theoDapAn));
  kiem('tổng trong manifest khớp số dòng all.jsonl và tổng 3 phần',
    manifest.tongViDu === rows.length &&
    manifest.theoPhan.train + manifest.theoPhan.val + manifest.theoPhan.holdout === rows.length);

  const phanTheoMoTa = new Map();
  let cauTrucOk = true;
  let chiTietLoi = '';
  for (const row of rows) {
    if (typeof row.laNhomConLai !== 'boolean') {
      cauTrucOk = false;
      chiTietLoi = `thiếu boolean laNhomConLai ở ${row.id}`;
      break;
    }
    if (!['train', 'val', 'holdout'].includes(row.phan)) {
      cauTrucOk = false;
      chiTietLoi = `phan không hợp lệ ở ${row.id}: ${row.phan}`;
      break;
    }
    const mk = khongDau(row.moTa);
    if (phanTheoMoTa.has(mk) && phanTheoMoTa.get(mk) !== row.phan) {
      cauTrucOk = false;
      chiTietLoi = `rò moTa giữa các phần ở ${row.id}`;
      break;
    }
    phanTheoMoTa.set(mk, row.phan);

    if (row.noiDung !== 'Mô tả nào dưới đây đúng với hàng của anh/chị?') {
      cauTrucOk = false;
      chiTietLoi = `sai noiDung ở ${row.id}`;
      break;
    }
    if (!Array.isArray(row.cuaSo) || row.cuaSo.length < 2 || row.cuaSo.length > 5) {
      cauTrucOk = false;
      chiTietLoi = `sai cuaSo ở ${row.id}`;
      break;
    }
    if (!Array.isArray(row.luaChon) || row.luaChon.length !== row.cuaSo.length + 1) {
      cauTrucOk = false;
      chiTietLoi = `sai số luaChon ở ${row.id}`;
      break;
    }
    for (let i = 0; i < row.cuaSo.length; i += 1) {
      const h4 = row.cuaSo[i];
      const lc = row.luaChon[i];
      const tenChuan = String(chu(`bieu:${h4}`) || '').trim();
      if (lc.value !== `NHOM_${h4}` || lc.labelVi !== tenChuan || JSON.stringify(lc.giu) !== JSON.stringify([h4])) {
        cauTrucOk = false;
        chiTietLoi = `sai lựa chọn nhóm ${h4} ở ${row.id}`;
        break;
      }
    }
    if (!cauTrucOk) break;
    const cuoi = row.luaChon[row.luaChon.length - 1];
    if (cuoi.value !== 'KHONG_MO_TA_NAO' || cuoi.labelVi !== 'Không mô tả nào ở trên đúng' || !Array.isArray(cuoi.giu)) {
      cauTrucOk = false;
      chiTietLoi = `sai lựa chọn cuối KHONG_MO_TA_NAO ở ${row.id}`;
      break;
    }
    const mongDoi = row.cuaSo.includes(row.nhomDung) ? `NHOM_${row.nhomDung}` : 'KHONG_MO_TA_NAO';
    if (row.dapAn !== mongDoi) {
      cauTrucOk = false;
      chiTietLoi = `sai dapAn ở ${row.id}: có ${row.dapAn}, đợi ${mongDoi}`;
      break;
    }
  }
  kiem('mọi bản ghi khớp đúng hợp đồng câu hỏi G10 dauDocNhanDangNhom và không rò split', cauTrucOk, chiTietLoi);

  // 4. Kiểm chống lọt bộ thử 1.815 ca phải đạt tongTrung === 0
  const rKiem = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_1}`, '--json']);
  const kqKiem = JSON.parse(rKiem.stdout || '{}');
  kiem('kiem-lot-bo-thu-3099 trả tongBoThu=1815, tongTrung=0, EXIT=0',
    rKiem.exit === 0 && kqKiem.tongBoThu === 1815 && kqKiem.tongTrung === 0,
    `exit=${rKiem.exit} ${rKiem.stdout}`);

  // 5. Gài ca lọt từ thu-sach-hai-phan (cả trùng ID lẫn trùng mô tả không dấu) phải bắt được với EXIT=1
  const { ds: boThu } = napBoThu('thu-sach-hai-phan', 1, 2);
  fs.mkdirSync(DIR_LEAK, { recursive: true });
  const dongLot = [
    {
      id: `tien_le:${boThu[0].id}`,
      nguon: 'tien_le',
      nguonId: boThu[0].id,
      moTa: 'mô tả bất kỳ không trùng chữ để kiểm tra bắt theo mã ca và số TB',
    },
    {
      id: 'bieu_thue:gia-mao-mo-ta',
      nguon: 'bieu_thue',
      nguonId: 'tax:00000000',
      moTa: khongDau(boThu[1].ten).toUpperCase(),
    },
  ];
  fs.writeFileSync(path.join(DIR_LEAK, 'all.jsonl'), `${dongLot.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
  const rLot = chayNode(['scripts/kiem-lot-bo-thu-3099.mjs', `--du-lieu=${DIR_LEAK}`, '--json']);
  const kqLot = JSON.parse(rLot.stdout || '{}');
  kiem('cổng kiểm bắt được ca cài lọt (cả ID và mô tả chuẩn hoá) với EXIT=1',
    rLot.exit === 1 && kqLot.tongTrung >= 2 && kqLot.soTrungId >= 1 && kqLot.soTrungMoTa >= 1,
    `exit=${rLot.exit} ${rLot.stdout}`);

  // 6. Không có byte 0x25 trong các kịch bản mới và manifest.json
  const tepSoan = [
    path.join(GOC, 'scripts/sinh-du-lieu-day-nhan-dang-nhom.mjs'),
    path.join(GOC, 'scripts/kiem-lot-bo-thu-3099.mjs'),
    path.join(GOC, 'scripts/test-sinh-du-lieu-day-nhan-dang-nhom.mjs'),
    path.join(DIR_1, 'manifest.json'),
  ];
  const co0x25 = tepSoan.filter((p) => fs.readFileSync(p).includes(0x25));
  kiem('không có byte 0x25 trong các kịch bản mới và manifest.json', co0x25.length === 0, co0x25.join(', '));
} finally {
  donSach();
}

console.log(`${dat}/${dat + hong} passed, ${hong} failed`);
process.exit(hong === 0 ? 0 : 1);
