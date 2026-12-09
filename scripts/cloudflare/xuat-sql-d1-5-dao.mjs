#!/usr/bin/env node
/**
 * scripts/cloudflare/xuat-sql-d1-5-dao.mjs
 * CLI sinh bo tep SQL nap Cloudflare D1 cho 5 dao (gioi han <= 60 KB/tep, <= 90.000 dong/dot).
 *
 * Dung:
 *   node scripts/cloudflare/xuat-sql-d1-5-dao.mjs --tu-goi <thu-muc-goi> --ra <thu-muc-sql> [--tran-byte-tep 60000] [--tran-dong-dot 90000] [--json]
 *   node scripts/cloudflare/xuat-sql-d1-5-dao.mjs --dong-goi-truc-tiep [--chuong 39,73,84,85] --ra <thu-muc-sql> [--json]
 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const {
  TRAN_BYTE_TEP_SQL_MAC_DINH,
  TRAN_DONG_DOT_MAC_DINH,
  dongGoi5DaoCloudflare,
  xuatSqlD1Cho5Dao,
} = require('../../lib/cloudflare/nam-dao-cf.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC_MAC_DINH = path.resolve(__dirname, '..', '..');

function docSoNguyenDuong(val, tenCo) {
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) {
    console.error(`LOI: gia tri ${tenCo} phai la so nguyen duong: ${val}`);
    process.exit(2);
  }
  return n;
}

function docThamSo(argv) {
  const kq = {
    tuGoiDir: null,
    dongGoiTrucTiep: false,
    dsChuong: null,
    raDir: null,
    tranByteMoiTep: TRAN_BYTE_TEP_SQL_MAC_DINH,
    tranDongMoiDot: TRAN_DONG_DOT_MAC_DINH,
    json: false,
    help: false,
  };

  const docGiaTri = (i, tenCo) => {
    const val = argv[i];
    if (!val || val.startsWith('--')) {
      console.error(`LOI: thieu gia tri sau ${tenCo}`);
      process.exit(2);
    }
    return val;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      kq.help = true;
    } else if (a === '--json') {
      kq.json = true;
    } else if (a === '--dong-goi-truc-tiep') {
      kq.dongGoiTrucTiep = true;
    } else if (a === '--tu-goi') {
      kq.tuGoiDir = docGiaTri(++i, '--tu-goi');
    } else if (a.startsWith('--tu-goi=')) {
      kq.tuGoiDir = a.slice('--tu-goi='.length);
    } else if (a === '--ra') {
      kq.raDir = docGiaTri(++i, '--ra');
    } else if (a.startsWith('--ra=')) {
      kq.raDir = a.slice('--ra='.length);
    } else if (a === '--chuong') {
      kq.dsChuong = docGiaTri(++i, '--chuong').split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a.startsWith('--chuong=')) {
      kq.dsChuong = a.slice('--chuong='.length).split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a === '--tran-byte-tep') {
      kq.tranByteMoiTep = docSoNguyenDuong(docGiaTri(++i, '--tran-byte-tep'), '--tran-byte-tep');
    } else if (a.startsWith('--tran-byte-tep=')) {
      kq.tranByteMoiTep = docSoNguyenDuong(a.slice('--tran-byte-tep='.length), '--tran-byte-tep');
    } else if (a === '--tran-dong-dot') {
      kq.tranDongMoiDot = docSoNguyenDuong(docGiaTri(++i, '--tran-dong-dot'), '--tran-dong-dot');
    } else if (a.startsWith('--tran-dong-dot=')) {
      kq.tranDongMoiDot = docSoNguyenDuong(a.slice('--tran-dong-dot='.length), '--tran-dong-dot');
    } else {
      console.error(`LOI: co khong ho tro ${a}`);
      process.exit(2);
    }
  }
  return kq;
}

function kiemThuMucRaAnToan(raDir) {
  const raAbs = path.resolve(raDir);
  const gocAbs = path.resolve(GOC_MAC_DINH);
  const dataAbs = path.join(gocAbs, 'data');
  if (
    raAbs === gocAbs
    || raAbs.startsWith(`${gocAbs}${path.sep}`)
    || raAbs === dataAbs
    || raAbs.startsWith(`${dataAbs}${path.sep}`)
  ) {
    console.error(`LOI: cam ghi SQL xuat D1 vao thu muc repo hoac data/: ${raAbs}`);
    process.exit(2);
  }
  return raAbs;
}

function chay() {
  const opts = docThamSo(process.argv.slice(2));
  if (opts.help) {
    console.log('Dung: node scripts/cloudflare/xuat-sql-d1-5-dao.mjs (--tu-goi <dir> | --dong-goi-truc-tiep [--chuong ...]) --ra <sql-dir> [--tran-byte-tep 60000] [--tran-dong-dot 90000] [--json]');
    process.exit(0);
  }
  if (!opts.raDir) {
    console.error('LOI: thieu --ra <thu-muc-sql-ngoai-repo>');
    process.exit(2);
  }
  if (!opts.tuGoiDir && !opts.dongGoiTrucTiep) {
    console.error('LOI: can --tu-goi <thu-muc-goi> hoac --dong-goi-truc-tiep');
    process.exit(2);
  }
  if (opts.tranByteMoiTep < 4096 || opts.tranByteMoiTep > 95000) {
    console.error(`LOI: --tran-byte-tep phai nam trong [4096..95000], nhan ${opts.tranByteMoiTep}`);
    process.exit(2);
  }
  if (opts.tranDongMoiDot < 1 || opts.tranDongMoiDot > 95000) {
    console.error(`LOI: --tran-dong-dot phai nam trong [1..95000], nhan ${opts.tranDongMoiDot}`);
    process.exit(2);
  }

  const sqlRaAbs = kiemThuMucRaAnToan(opts.raDir);
  let goiTam = null;
  let thuMucGoi = opts.tuGoiDir ? path.resolve(opts.tuGoiDir) : null;

  try {
    if (opts.dongGoiTrucTiep) {
      goiTam = fs.mkdtempSync(path.join(os.tmpdir(), 'cf5dao-goi-'));
      thuMucGoi = goiTam;
      dongGoi5DaoCloudflare({
        thuMucGoc: GOC_MAC_DINH,
        thuMucRa: goiTam,
        dsChuong: opts.dsChuong,
      });
    }

    const keHoach = xuatSqlD1Cho5Dao({
      thuMucGoi,
      thuMucSqlRa: sqlRaAbs,
      tranByteMoiTep: opts.tranByteMoiTep,
      tranDongMoiDot: opts.tranDongMoiDot,
    });

    if (opts.json) {
      console.log(JSON.stringify({ ok: true, keHoach }, null, 2));
    } else {
      console.log(`PASS xuat SQL D1: bundleSha=${keHoach.bundleSha.slice(0, 12)} dao=${Object.keys(keHoach.dao).length}`);
    }
  } finally {
    if (goiTam) fs.rmSync(goiTam, { recursive: true, force: true });
  }
}

try {
  chay();
} catch (err) {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
}
