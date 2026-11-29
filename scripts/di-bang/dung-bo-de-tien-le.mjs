#!/usr/bin/env node
/**
 * Dựng bộ đề tiền lệ (M-83) từ nguồn công khai `data/precedents.json`
 * cho 16 chương hiện có trên `main`, áp 3 luật lọc của #2516 và sinh `nguon.json`.
 *
 * Ba luật lọc:
 *   1. Bỏ ca có `maDung` không còn trong biểu hiện hành (`lib/hs-tree` không có nút).
 *   2. Gộp bản chép trùng: bỏ trùng tuyệt đối `(tenHang.toLowerCase(), maDung)` rồi
 *      gộp theo `(nguon, maDung)` khi có `nguon`, ưu tiên bản mô tả gọn (không mang
 *      khung `TM:` / `Theo hồ sơ đề nghị`).
 *   3. Bỏ ca có `tenHang` ngắn hơn 15 ký tự hoặc chứa ngay `maDung` (>= 6 chữ số)
 *      trong `tenHang`.
 *
 * Sử dụng:
 *   node scripts/di-bang/dung-bo-de-tien-le.mjs          # sinh/cập nhật 16 tệp .jsonl + nguon.json
 *   node scripts/di-bang/dung-bo-de-tien-le.mjs --kiem   # dựng trong bộ nhớ và đối chiếu từng byte với đĩa
 *   node scripts/di-bang/dung-bo-de-tien-le.mjs --dir-out <thư-mục> --nguon <tệp-precedents> [--kiem]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');

const require = createRequire(import.meta.url);
const hsTree = require(path.join(ROOT, 'lib', 'hs-tree.js'));

export const DANH_SACH_CHUONG = [
  '34', '39', '40', '48', '56', '71', '73', '76',
  '83', '84', '85', '87', '90', '94', '95', '96',
];

export const CHUONG_CU = ['39', '40', '84', '85', '94'];
export const CHUONG_MOI = ['34', '48', '56', '71', '73', '76', '83', '87', '90', '95', '96'];

const RE_KHUNG_RUOM_RA = /^TM:|Theo hồ sơ đề nghị/i;
const KHOA_BAT_BUOC = ['tenHang', 'maDung', 'nguon', 'ketLuan'];

export function laKhungRuomRa(tenHang) {
  return RE_KHUNG_RUOM_RA.test(String(tenHang || ''));
}

export function coChuaMaTrongTen(tenHang, maDung) {
  if (!maDung || maDung.length < 6) return false;
  const sach = String(tenHang || '').replace(/[.\s-]/g, '');
  return sach.includes(maDung);
}

export function tinhSha256TapTin(duongDan) {
  const buf = fs.readFileSync(duongDan);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function locMotChuong(precedentsMap, chuong) {
  const tho = [];
  for (const [maKhoa, danhSach] of Object.entries(precedentsMap)) {
    if (!Array.isArray(danhSach)) continue;
    for (const muc of danhSach) {
      if (!muc || typeof muc !== 'object') continue;
      const maDung = String(muc.outcome || maKhoa).replace(/[^0-9]/g, '');
      if (!maDung.startsWith(chuong)) continue;
      const tenHang = String(muc.productName || '').trim();
      const nguon = String(muc.tbTchqNumber || '').trim();
      const ketLuan = String(muc.technicalSpec || '').trim();
      tho.push({ tenHang, maDung, nguon, ketLuan });
    }
  }

  const daThayTrungTuyetDoi = new Set();
  const sauLocCoBan = [];
  for (const dong of tho) {
    if (!hsTree.nodeOf(dong.maDung)) continue;
    if (dong.tenHang.length < 15) continue;
    if (coChuaMaTrongTen(dong.tenHang, dong.maDung)) continue;
    const khoaTuyetDoi = `${dong.tenHang.toLowerCase()}||${dong.maDung}`;
    if (daThayTrungTuyetDoi.has(khoaTuyetDoi)) continue;
    daThayTrungTuyetDoi.add(khoaTuyetDoi);
    sauLocCoBan.push(dong);
  }

  const nhomTheoVanBan = new Map();
  const thuTuNhom = [];
  for (const dong of sauLocCoBan) {
    const khoaNhom = dong.nguon
      ? `${dong.nguon}||${dong.maDung}`
      : `__KHONG_NGUON__${thuTuNhom.length}`;
    if (!nhomTheoVanBan.has(khoaNhom)) {
      nhomTheoVanBan.set(khoaNhom, []);
      thuTuNhom.push(khoaNhom);
    }
    nhomTheoVanBan.get(khoaNhom).push(dong);
  }

  const sauLoc = thuTuNhom.map((khoaNhom) => {
    const cacBan = nhomTheoVanBan.get(khoaNhom);
    return cacBan.find((x) => !laKhungRuomRa(x.tenHang)) || cacBan[0];
  });

  return {
    chuong,
    soCaTho: tho.length,
    soCaSauLoc: sauLoc.length,
    cacDong: sauLoc,
    noiDungJsonl: sauLoc.length > 0
      ? `${sauLoc.map((d) => JSON.stringify(d)).join('\n')}\n`
      : '',
  };
}

export function dungTrongBoNho({
  duongDanNguon = path.join(ROOT, 'data', 'precedents.json'),
  danhSachChuong = DANH_SACH_CHUONG,
  nhanNguon = 'data/precedents.json',
} = {}) {
  const bufNguon = fs.readFileSync(duongDanNguon);
  const sha256 = crypto.createHash('sha256').update(bufNguon).digest('hex');
  const duLieu = JSON.parse(bufNguon.toString('utf8'));
  const precedentsMap = duLieu.precedents || duLieu;

  const tapChuong = {};
  const bangThongKe = [];
  let tongSoCaTho = 0;
  let tongSoCaSauLoc = 0;

  for (const chuong of danhSachChuong) {
    const kq = locMotChuong(precedentsMap, chuong);
    tapChuong[chuong] = kq;
    bangThongKe.push({
      chuong,
      soCaTho: kq.soCaTho,
      soCaSauLoc: kq.soCaSauLoc,
    });
    tongSoCaTho += kq.soCaTho;
    tongSoCaSauLoc += kq.soCaSauLoc;
  }

  const metadata = {
    nguon: nhanNguon,
    sha256,
    chuong: bangThongKe,
    tongSoChuong: danhSachChuong.length,
    tongSoCaTho,
    tongSoCaSauLoc,
  };

  return {
    tapChuong,
    metadata,
    noiDungNguonJson: `${JSON.stringify(metadata, null, 2)}\n`,
  };
}

export function kiemTraNoiDungJsonl(noiDung, chuong, tenTep) {
  const loi = [];
  if (noiDung.includes('\r')) {
    loi.push(`${tenTep}: chứa ký tự CR (CRLF), bắt buộc chỉ dùng LF`);
  }
  if (noiDung.length > 0 && !noiDung.endsWith('\n')) {
    loi.push(`${tenTep}: thiếu ký tự xuống dòng ở cuối tệp`);
  }
  const cacDongTho = noiDung.length === 0 ? [] : noiDung.trimEnd().split('\n');
  const daThayVanBanMa = new Set();
  const daThayTenMa = new Set();

  for (let i = 0; i < cacDongTho.length; i++) {
    const soDong = i + 1;
    let obj;
    try {
      obj = JSON.parse(cacDongTho[i]);
    } catch (err) {
      loi.push(`${tenTep} dòng ${soDong}: JSON không hợp lệ (${err.message})`);
      continue;
    }
    const khoa = Object.keys(obj);
    if (
      khoa.length !== KHOA_BAT_BUOC.length ||
      !KHOA_BAT_BUOC.every((k, idx) => khoa[idx] === k)
    ) {
      loi.push(`${tenTep} dòng ${soDong}: sai danh sách trường (${khoa.join(',')})`);
      continue;
    }
    const { tenHang, maDung, nguon, ketLuan } = obj;
    if (typeof tenHang !== 'string' || tenHang.trim().length < 15) {
      loi.push(`${tenTep} dòng ${soDong}: tenHang quá ngắn hoặc rỗng`);
    }
    if (typeof maDung !== 'string' || !/^\d{4,8}$/.test(maDung)) {
      loi.push(`${tenTep} dòng ${soDong}: maDung không hợp lệ (${maDung})`);
    } else {
      if (!maDung.startsWith(chuong)) {
        loi.push(`${tenTep} dòng ${soDong}: maDung ${maDung} không thuộc chương ${chuong}`);
      }
      if (!hsTree.nodeOf(maDung)) {
        loi.push(`${tenTep} dòng ${soDong}: maDung ${maDung} không còn trong biểu hiện hành`);
      }
      if (coChuaMaTrongTen(tenHang, maDung)) {
        loi.push(`${tenTep} dòng ${soDong}: maDung ${maDung} xuất hiện ngay trong tenHang`);
      }
    }
    if (typeof nguon !== 'string' || typeof ketLuan !== 'string') {
      loi.push(`${tenTep} dòng ${soDong}: nguon hoặc ketLuan không phải chuỗi`);
    }
    const khoaTenMa = `${String(tenHang || '').toLowerCase()}||${maDung}`;
    if (daThayTenMa.has(khoaTenMa)) {
      loi.push(`${tenTep} dòng ${soDong}: trùng (tenHang, maDung) với dòng trước`);
    }
    daThayTenMa.add(khoaTenMa);

    if (nguon && nguon.trim()) {
      const khoaVbMa = `${nguon.trim()}||${maDung}`;
      if (daThayVanBanMa.has(khoaVbMa)) {
        loi.push(`${tenTep} dòng ${soDong}: trùng văn bản và mã (${nguon} + ${maDung})`);
      }
      daThayVanBanMa.add(khoaVbMa);
    }
  }
  return { loi, soDong: cacDongTho.length };
}

export function kiemTraBoDeTienLe({
  duongDanNguon = path.join(ROOT, 'data', 'precedents.json'),
  dirOut = path.join(ROOT, 'docs', 'di-bang', 'bo-de-tien-le'),
  danhSachChuong = DANH_SACH_CHUONG,
} = {}) {
  const loi = [];
  const ketQuaBoNho = dungTrongBoNho({ duongDanNguon, danhSachChuong });

  // 1. Kiểm tính hợp lệ nội tại + đối chiếu từng byte từng tệp chương
  for (const chuong of danhSachChuong) {
    const tenTep = `${chuong}.jsonl`;
    const duongDanTep = path.join(dirOut, tenTep);
    if (!fs.existsSync(duongDanTep)) {
      loi.push(`Thiếu tệp ${tenTep}`);
      continue;
    }
    const bufDia = fs.readFileSync(duongDanTep);
    const chuoiDia = bufDia.toString('utf8');
    const ktNoiTai = kiemTraNoiDungJsonl(chuoiDia, chuong, tenTep);
    loi.push(...ktNoiTai.loi);

    const bufBoNho = Buffer.from(ketQuaBoNho.tapChuong[chuong].noiDungJsonl, 'utf8');
    if (!bufDia.equals(bufBoNho)) {
      loi.push(
        `${tenTep}: lệch từng byte so với kết quả dựng lại trong bộ nhớ ` +
        `(đĩa ${ktNoiTai.soDong} dòng / ${bufDia.length} byte vs bộ nhớ ` +
        `${ketQuaBoNho.tapChuong[chuong].soCaSauLoc} dòng / ${bufBoNho.length} byte)`,
      );
    }
  }

  // 2. Kiểm tệp nguon.json từng byte
  const duongDanNguonJson = path.join(dirOut, 'nguon.json');
  if (!fs.existsSync(duongDanNguonJson)) {
    loi.push('Thiếu tệp nguon.json');
  } else {
    const bufDia = fs.readFileSync(duongDanNguonJson);
    const bufBoNho = Buffer.from(ketQuaBoNho.noiDungNguonJson, 'utf8');
    if (!bufDia.equals(bufBoNho)) {
      loi.push(
        `nguon.json: lệch từng byte so với kết quả dựng lại trong bộ nhớ ` +
        `(đĩa ${bufDia.length} byte vs bộ nhớ ${bufBoNho.length} byte)`,
      );
    }
  }

  return {
    dat: loi.length === 0,
    loi,
    metadata: ketQuaBoNho.metadata,
  };
}

export function ghiBoDeTienLe({
  duongDanNguon = path.join(ROOT, 'data', 'precedents.json'),
  dirOut = path.join(ROOT, 'docs', 'di-bang', 'bo-de-tien-le'),
  danhSachChuong = DANH_SACH_CHUONG,
} = {}) {
  fs.mkdirSync(dirOut, { recursive: true });
  const ketQua = dungTrongBoNho({ duongDanNguon, danhSachChuong });
  const daGhi = [];

  for (const chuong of danhSachChuong) {
    const duongDanTep = path.join(dirOut, `${chuong}.jsonl`);
    const bufMoi = Buffer.from(ketQua.tapChuong[chuong].noiDungJsonl, 'utf8');
    const giongCu = fs.existsSync(duongDanTep) && fs.readFileSync(duongDanTep).equals(bufMoi);
    if (!giongCu) {
      fs.writeFileSync(duongDanTep, bufMoi);
      daGhi.push(`${chuong}.jsonl`);
    }
  }

  const duongDanNguonJson = path.join(dirOut, 'nguon.json');
  const bufNguonJson = Buffer.from(ketQua.noiDungNguonJson, 'utf8');
  const giongNguonCu =
    fs.existsSync(duongDanNguonJson) && fs.readFileSync(duongDanNguonJson).equals(bufNguonJson);
  if (!giongNguonCu) {
    fs.writeFileSync(duongDanNguonJson, bufNguonJson);
    daGhi.push('nguon.json');
  }

  return { ketQua, daGhi };
}

function phanTichThamSo(argv) {
  const opts = {
    kiem: false,
    duongDanNguon: path.join(ROOT, 'data', 'precedents.json'),
    dirOut: path.join(ROOT, 'docs', 'di-bang', 'bo-de-tien-le'),
    danhSachChuong: DANH_SACH_CHUONG,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--kiem') opts.kiem = true;
    else if (a === '--nguon' && argv[i + 1]) opts.duongDanNguon = path.resolve(argv[++i]);
    else if (a === '--dir-out' && argv[i + 1]) opts.dirOut = path.resolve(argv[++i]);
    else if (a === '--chuong' && argv[i + 1]) {
      opts.danhSachChuong = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return opts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const opts = phanTichThamSo(process.argv.slice(2));
  if (opts.kiem) {
    const kq = kiemTraBoDeTienLe(opts);
    if (!kq.dat) {
      console.error(`FAIL dung-bo-de-tien-le --kiem (${kq.loi.length} lỗi):`);
      for (const l of kq.loi) console.error(`  - ${l}`);
      process.exit(1);
    }
    console.log(
      `PASS dung-bo-de-tien-le --kiem: ${kq.metadata.tongSoChuong} chương, ` +
      `${kq.metadata.tongSoCaTho} ca thô -> ${kq.metadata.tongSoCaSauLoc} ca sau lọc ` +
      `(khớp từng byte, sha256=${kq.metadata.sha256.slice(0, 12)})`,
    );
  } else {
    const { ketQua, daGhi } = ghiBoDeTienLe(opts);
    const { metadata } = ketQua;
    console.log(
      `DONE dung-bo-de-tien-le: ${metadata.tongSoChuong} chương, ` +
      `${metadata.tongSoCaTho} ca thô -> ${metadata.tongSoCaSauLoc} ca sau lọc ` +
      `(ghi ${daGhi.length} tệp, sha256=${metadata.sha256.slice(0, 12)})`,
    );
    for (const c of metadata.chuong) {
      console.log(`  ch.${c.chuong}: ${c.soCaTho} -> ${c.soCaSauLoc}`);
    }
  }
}
