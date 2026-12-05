#!/usr/bin/env node
/**
 * scripts/test-cong-van-tay-so-tay.mjs — Cổng chống tái phát (#2705, #2710):
 *   1. Kiểm trực tiếp nhánh hiện tại: mọi data/so-tay/<nhom>.json đã sửa phải đồng bộ vanTayGoi.
 *   2. Ca thuận trên dữ liệu thật: sửa nhóm 3926 tự khoanh vùng cả nhóm liên quan cùng/khác chương và PASS.
 *   3. Ca ngược bắt buộc (mô phỏng đúng lỗi #2705 & #2710):
 *      - Sửa so-tay/3926.json trỏ sang 5604 mà quên cập nhật 3926.json → ĐỎ ngay.
 *      - Sửa so-tay/3926.json trỏ sang 5604 mà quên cập nhật 5604.json (chương 56 khác chương!) → ĐỎ ngay.
 *      - Đổi vanTayGoiLanDocDau mà thiếu ghiChuVanTayGoi → ĐỎ ngay.
 *      - Lệch chuong.json.vanTayGoi → ĐỎ ngay.
 */
import './test-isolate-data.mjs';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { napLuatCong } from './ho-so-ma/cong.mjs';
import { napBieuMeta } from './ho-so-ma/bang-anh-em.mjs';
import { THU_MUC_DOC_MOT_LAN } from './ho-so-ma/doc-mot-lan.mjs';
import {
  kiemVanTayKhiSuaSoTay,
  timNhomAnhHuongTuSoTay,
} from './kiem-van-tay-khi-sua-so-tay.mjs';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LUAT_THAT = path.join(GOC, 'data', 'luat-goc');
const HO_SO_THAT = path.join(GOC, 'data', 'ho-so-ma');

let xanh = 0;
let do_ = 0;
function ca(ten, dieuKien, chiTiet = '') {
  if (dieuKien) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    const msg = typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet).slice(0, 400);
    console.log(`FAIL ${ten}${msg ? ` — ${msg}` : ''}`);
  }
}

const L = napLuatCong(LUAT_THAT);
const bieuMeta = napBieuMeta(LUAT_THAT);

// 1. Kiểm nhánh hiện tại (auto-detect data/so-tay/*.json đã sửa so với origin/main)
const kqRepo = kiemVanTayKhiSuaSoTay({ L, bieuMeta });
ca(
  'nhánh hiện tại: mọi data/so-tay/<nhom>.json đã sửa đều đồng bộ vanTayGoi (hoặc không sửa sổ tay)',
  kqRepo.ok === true,
  kqRepo.lech,
);

// 2. Ca thuận trên dữ liệu thật (5604 — tự khoanh vùng cả nhóm liên quan và PASS)
const kqThuan = kiemVanTayKhiSuaSoTay({ nhomSua: ['5604'], L, bieuMeta });
ca(
  'ca thuận (5604): tự khoanh vùng nhóm liên quan và khớp 100% vanTayGoi',
  kqThuan.ok === true && kqThuan.nhomKiem.includes('5604') && kqThuan.nhomKiem.length > 1 && kqThuan.lech.length === 0,
  kqThuan,
);

// 3. Ca ngược trong thư mục tạm cô lập (tái hiện đúng lỗi #2705 & #2710)
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cong-vantay-sotay-'));
try {
  const tmpSoTay = path.join(tmpRoot, 'so-tay');
  const tmpHoSo = path.join(tmpRoot, 'ho-so-ma');
  fs.mkdirSync(tmpSoTay, { recursive: true });
  for (const [ch, files] of [['39', ['chuong.json', '3926.json']], ['56', ['chuong.json', '5604.json']]]) {
    const srcDir = path.join(HO_SO_THAT, THU_MUC_DOC_MOT_LAN, ch);
    const dstDir = path.join(tmpHoSo, THU_MUC_DOC_MOT_LAN, ch);
    fs.mkdirSync(dstDir, { recursive: true });
    for (const f of files) {
      fs.copyFileSync(path.join(srcDir, f), path.join(dstDir, f));
    }
  }

  // Mô phỏng sửa data/so-tay/3926.json thêm loại trừ sang 5604 (#2705, #2710)
  const st3926 = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'so-tay', '3926.json'), 'utf8'));
  st3926.loaiTru = [...(st3926.loaiTru || []), { sangNhom: '5604', dieuKien: 'vải bọc cao su giả lập' }];
  fs.writeFileSync(path.join(tmpSoTay, '3926.json'), `${JSON.stringify(st3926, null, 2)}\n`);

  const nhomMoRong = timNhomAnhHuongTuSoTay(['3926'], { soTayDir: tmpSoTay, hoSoDir: tmpHoSo, baseRef: 'HEAD' });
  ca(
    'timNhomAnhHuongTuSoTay: sửa 3926.json trỏ sang 5604 tự kéo cả 3926 lẫn 5604 (khác chương) vào diện kiểm',
    nhomMoRong.includes('3926') && nhomMoRong.includes('5604'),
    nhomMoRong,
  );

  // 3a) Quên đồng bộ 3926.json -> bị bắt ĐỎ
  const p3926 = path.join(tmpHoSo, THU_MUC_DOC_MOT_LAN, '39', '3926.json');
  const orig3926 = fs.readFileSync(p3926, 'utf8');
  const obj3926 = JSON.parse(orig3926);
  obj3926.nhom.vanTayGoi = '0'.repeat(64);
  fs.writeFileSync(p3926, `${JSON.stringify(obj3926, null, 2)}\n`);
  const kqLech3926 = kiemVanTayKhiSuaSoTay({ nhomSua: ['3926'], soTayDir: tmpSoTay, hoSoDir: tmpHoSo, L, bieuMeta });
  ca(
    'ca ngược (#2705): lệch nhom.vanTayGoi ở chính nhóm sửa (3926.json) bị chặn ĐỎ',
    kqLech3926.ok === false && kqLech3926.lech.some((x) => x.tep === 'doc-mot-lan/39/3926.json' && x.loai === 'vanTayGoi-nhom-lech'),
    kqLech3926.lech,
  );
  fs.writeFileSync(p3926, orig3926);

  // 3b) Quên đồng bộ 5604.json (chương khác bị trỏ tới!) -> bị bắt ĐỎ
  const p5604 = path.join(tmpHoSo, THU_MUC_DOC_MOT_LAN, '56', '5604.json');
  const orig5604 = fs.readFileSync(p5604, 'utf8');
  const obj5604 = JSON.parse(orig5604);
  obj5604.nhom.vanTayGoi = '1'.repeat(64);
  fs.writeFileSync(p5604, `${JSON.stringify(obj5604, null, 2)}\n`);
  const kqLech5604 = kiemVanTayKhiSuaSoTay({ nhomSua: ['3926'], soTayDir: tmpSoTay, hoSoDir: tmpHoSo, L, bieuMeta });
  ca(
    'ca ngược (#2705/#2710): sửa 3926 làm đổi vanTayGoi của nhóm đích 5604 (chương 56) mà quên cập nhật 5604.json bị chặn ĐỎ',
    kqLech5604.ok === false && kqLech5604.lech.some((x) => x.tep === 'doc-mot-lan/56/5604.json' && x.loai === 'vanTayGoi-nhom-lech'),
    kqLech5604.lech,
  );

  // 3c) Có vanTayGoiLanDocDau khác vanTayGoi nhưng thiếu ghiChuVanTayGoi -> bị bắt ĐỎ
  const obj5604ThieuGhiChu = JSON.parse(orig5604);
  obj5604ThieuGhiChu.nhom.vanTayGoiLanDocDau = 'a'.repeat(64);
  delete obj5604ThieuGhiChu.nhom.ghiChuVanTayGoi;
  fs.writeFileSync(p5604, `${JSON.stringify(obj5604ThieuGhiChu, null, 2)}\n`);
  const kqThieuGhiChu = kiemVanTayKhiSuaSoTay({ nhomSua: ['3926'], soTayDir: tmpSoTay, hoSoDir: tmpHoSo, L, bieuMeta });
  ca(
    'ca ngược: vanTayGoiLanDocDau !== vanTayGoi mà thiếu ghiChuVanTayGoi bị chặn ĐỎ',
    kqThieuGhiChu.ok === false && kqThieuGhiChu.lech.some((x) => x.tep === 'doc-mot-lan/56/5604.json' && x.loai === 'thieu-ghiChuVanTayGoi'),
    kqThieuGhiChu.lech,
  );
  fs.writeFileSync(p5604, orig5604);

  // 3d) Lệch chuong.json.vanTayGoi -> bị bắt ĐỎ
  const pCh56 = path.join(tmpHoSo, THU_MUC_DOC_MOT_LAN, '56', 'chuong.json');
  const origCh56 = fs.readFileSync(pCh56, 'utf8');
  const objCh56 = JSON.parse(origCh56);
  objCh56.vanTayGoi = 'f'.repeat(64);
  fs.writeFileSync(pCh56, `${JSON.stringify(objCh56, null, 2)}\n`);
  const kqCh56 = kiemVanTayKhiSuaSoTay({ nhomSua: ['3926'], soTayDir: tmpSoTay, hoSoDir: tmpHoSo, L, bieuMeta });
  ca(
    'ca ngược: chuong.json.vanTayGoi lệch gói dựng lại bị chặn ĐỎ',
    kqCh56.ok === false && kqCh56.lech.some((x) => x.tep === 'doc-mot-lan/56/chuong.json' && x.loai === 'vanTayGoi-chuong-lech'),
    kqCh56.lech,
  );
  fs.writeFileSync(pCh56, origCh56);
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}

// 4. Kiểm CLI thực thi được và thoát 0 với --nhom 5604
let cliOk = false;
let cliOut = '';
try {
  cliOut = execFileSync(process.execPath, [path.join(GOC, 'scripts', 'kiem-van-tay-khi-sua-so-tay.mjs'), '--nhom', '5604'], {
    cwd: GOC,
    encoding: 'utf8',
    env: { ...process.env, GEMINI_API_KEY: '', GOOGLE_API_KEY: '' },
  });
  cliOk = cliOut.includes('PASS kiem-van-tay-khi-sua-so-tay');
} catch (err) {
  cliOut = `${err.stdout || ''}\n${err.stderr || ''}`;
}
ca('CLI scripts/kiem-van-tay-khi-sua-so-tay.mjs --nhom 5604 thoát 0', cliOk, cliOut);

console.log(`\n${xanh} passed, ${do_} failed`);
if (do_ > 0) process.exit(1);
