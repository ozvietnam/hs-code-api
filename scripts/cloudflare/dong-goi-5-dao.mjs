#!/usr/bin/env node
/**
 * scripts/cloudflare/dong-goi-5-dao.mjs
 * CLI dong goi va kiem doi chung 5 dao Cloudflare tu du lieu goc cua hs-code-api.
 *
 * Dung:
 *   node scripts/cloudflare/dong-goi-5-dao.mjs --ra <thu-muc-ngoai-repo> [--chuong 39,73,84,85] [--khong-ho-so] [--khong-tep-nao] [--kiem-doi-chung] [--json]
 *
 * Goi toan bieu (khong --chuong) mang them tui ho so chu cho Dao 2 (tep dao-2-ho-so-tui.jsonl, #3122); --khong-ho-so de bo.
 * Goi toan bieu cung mang tep nao cho Dao 4 (dao-4-tep-nao.jsonl, khoa tep:<rel> trong d4_goi, #3122); --khong-tep-nao de bo.
 */

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { dongGoi5DaoCloudflare, kiemDoiChung5DaoVoiNha } = require('../../lib/cloudflare/nam-dao-cf.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC_MAC_DINH = path.resolve(__dirname, '..', '..');

function docThamSo(argv) {
  const kq = {
    raDir: null,
    dsChuong: null,
    kiemDoiChung: false,
    khongHoSo: false,
    khongTepNao: false,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      kq.help = true;
    } else if (a === '--json') {
      kq.json = true;
    } else if (a === '--khong-ho-so') {
      kq.khongHoSo = true;
    } else if (a === '--khong-tep-nao') {
      kq.khongTepNao = true;
    } else if (a === '--kiem-doi-chung') {
      kq.kiemDoiChung = true;
    } else if (a === '--ra' && i + 1 < argv.length) {
      const val = argv[++i];
      if (!val || val.startsWith('--')) {
        console.error('LOI: thieu duong dan sau --ra');
        process.exit(2);
      }
      kq.raDir = val;
    } else if (a.startsWith('--ra=')) {
      const val = a.slice('--ra='.length);
      if (!val) {
        console.error('LOI: --ra= khong duoc rong');
        process.exit(2);
      }
      kq.raDir = val;
    } else if (a === '--chuong' && i + 1 < argv.length) {
      const val = argv[++i];
      if (!val || val.startsWith('--')) {
        console.error('LOI: thieu danh sach chuong sau --chuong');
        process.exit(2);
      }
      kq.dsChuong = val.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a.startsWith('--chuong=')) {
      kq.dsChuong = a.slice('--chuong='.length).split(',').map((s) => s.trim()).filter(Boolean);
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
    console.error(`LOI: cam ghi goi xuat Cloudflare vao thu muc repo hoac data/: ${raAbs}`);
    process.exit(2);
  }
  return raAbs;
}

async function chay() {
  const opts = docThamSo(process.argv.slice(2));
  if (opts.help) {
    console.log('Dung: node scripts/cloudflare/dong-goi-5-dao.mjs --ra <thu-muc> [--chuong 39,73,84,85] [--khong-ho-so] [--khong-tep-nao] [--kiem-doi-chung] [--json]');
    process.exit(0);
  }
  if (!opts.raDir && !opts.kiemDoiChung) {
    console.error('LOI: can --ra <thu-muc> hoac --kiem-doi-chung');
    process.exit(2);
  }

  let outPack = null;
  if (opts.raDir) {
    const raAbs = kiemThuMucRaAnToan(opts.raDir);
    outPack = dongGoi5DaoCloudflare({
      thuMucGoc: GOC_MAC_DINH,
      thuMucRa: raAbs,
      dsChuong: opts.dsChuong,
      ...(opts.khongHoSo ? { hoSoChu: false } : {}),
      ...(opts.khongTepNao ? { tepNao: false } : {}),
    });
  }

  let outCheck = null;
  if (opts.kiemDoiChung) {
    outCheck = await kiemDoiChung5DaoVoiNha({
      thuMucGoc: GOC_MAC_DINH,
      dsChuong: opts.dsChuong || ['39', '73', '84', '85'],
    });
    if (!outCheck.dat) {
      console.error('FAIL cong doi chung 5 dao Cloudflare:', JSON.stringify(outCheck));
      process.exit(1);
    }
  }

  if (opts.json) {
    console.log(JSON.stringify({ ok: true, manifest: outPack?.manifest || null, doiChung: outCheck }, null, 2));
  } else {
    if (outPack) {
      console.log(`PASS dong goi 5 dao: bundleSha=${outPack.manifest.bundleSha.slice(0, 12)} soDong=${JSON.stringify(outPack.manifest.soDong)}`);
    }
    if (outCheck) {
      console.log(`PASS doi chung 5 dao voi nha: soKiemChu=${outCheck.soKiemChu} soLechChu=${outCheck.soLechChu} caDat=${outCheck.ketQuaCa.filter((x) => x.dat).length}/${outCheck.ketQuaCa.length}`);
    }
  }
}

chay().catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
