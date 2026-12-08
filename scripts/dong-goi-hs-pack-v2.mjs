#!/usr/bin/env node
/**
 * scripts/dong-goi-hs-pack-v2.mjs
 * CLI dong goi data/luat-goc/*.jsonl & data/thuc-the/*.jsonl thanh SQLite hs-pack@v2 + .manifest.json.
 *
 * Dung:
 *   node scripts/dong-goi-hs-pack-v2.mjs --ra <thu-muc-dich> [--chuong 39,84,85] [--goc <repo>] [--json]
 */

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { dongGoiHsPackV2 } = require('../lib/tri-thuc/hs-pack-v2.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC_MAC_DINH = path.resolve(__dirname, '..');

function docThamSo(argv) {
  const kq = {
    raDir: null,
    sqliteRa: null,
    manifestRa: null,
    gocDir: GOC_MAC_DINH,
    dsChuong: null,
    ngayTao: null,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      kq.help = true;
    } else if (a === '--json') {
      kq.json = true;
    } else if (a === '--ra' && i + 1 < argv.length) {
      kq.raDir = argv[++i];
    } else if (a === '--sqlite' && i + 1 < argv.length) {
      kq.sqliteRa = argv[++i];
    } else if (a === '--manifest' && i + 1 < argv.length) {
      kq.manifestRa = argv[++i];
    } else if (a === '--goc' && i + 1 < argv.length) {
      kq.gocDir = argv[++i];
    } else if (a === '--chuong' && i + 1 < argv.length) {
      kq.dsChuong = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (a === '--ngay-tao' && i + 1 < argv.length) {
      kq.ngayTao = argv[++i];
    } else {
      throw new Error(`Tham so khong hop le: ${a}`);
    }
  }

  return kq;
}

function inHuongDan() {
  console.log(
    [
      'Dung: node scripts/dong-goi-hs-pack-v2.mjs --ra <thu-muc-dich> [--chuong 39,84,85] [--goc <repo>] [--json]',
      'Hoac: node scripts/dong-goi-hs-pack-v2.mjs --sqlite <tep.sqlite> [--manifest <tep.manifest.json>] [--chuong ...]',
    ].join('\n'),
  );
}

try {
  const opts = docThamSo(process.argv.slice(2));
  if (opts.help) {
    inHuongDan();
    process.exit(0);
  }
  if (!opts.raDir && !opts.sqliteRa) {
    inHuongDan();
    process.exit(1);
  }

  const raDirAbs = opts.raDir ? path.resolve(opts.raDir) : null;
  const tepSqliteRa = opts.sqliteRa
    ? path.resolve(opts.sqliteRa)
    : path.join(raDirAbs, 'hs-pack-v2.sqlite');
  const tepManifestRa = opts.manifestRa
    ? path.resolve(opts.manifestRa)
    : (raDirAbs ? path.join(raDirAbs, 'hs-pack-v2.manifest.json') : undefined);

  const ketQua = dongGoiHsPackV2({
    thuMucGoc: path.resolve(opts.gocDir),
    tepSqliteRa,
    tepManifestRa,
    dsChuong: opts.dsChuong,
    ngayTao: opts.ngayTao || undefined,
  });

  if (opts.json) {
    console.log(JSON.stringify(ketQua, null, 2));
  } else {
    const chStr = ketQua.dsChuong ? ketQua.dsChuong.join(',') : 'ALL';
    console.log(
      `[hs-pack@v2] Da dong goi (${chStr}) trong ${ketQua.thoiGianMs} ms -> ${ketQua.tepSqliteRa} (sha=${ketQua.bundleSha.slice(0, 12)}, cau=${ketQua.soCauLuat}, thucThe=${ketQua.soThucThe})`,
    );
  }
} catch (err) {
  console.error(`[dong-goi-hs-pack-v2] LOI: ${err?.message || err}`);
  process.exit(1);
}
