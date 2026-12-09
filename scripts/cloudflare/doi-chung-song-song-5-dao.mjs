#!/usr/bin/env node
/**
 * scripts/cloudflare/doi-chung-song-song-5-dao.mjs
 * CLI chay doi chung song song giua 7 kenh o nha va 5 Dao Cloudflare tren bo chuan 4 so (Chang CF-3).
 *
 * Dung:
 *   node scripts/cloudflare/doi-chung-song-song-5-dao.mjs [--qua-d1-sqlite] [--gioi-han 200] [--nguong 185] [--bao-cao <tep-ngoai-repo>] [--json]
 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC_MAC_DINH = path.resolve(__dirname, '..', '..');

const {
  SO_DO_5_DAO_CF,
  dongGoi5DaoCloudflare,
  xuatSqlD1Cho5Dao,
  doiChungSongSongBoChuan5Dao,
} = require('../../lib/cloudflare/nam-dao-cf.js');

function docSoNguyenKhongAm(val, tenCo) {
  const n = Number(val);
  if (!Number.isInteger(n) || n < 0) {
    console.error(`LOI: gia tri ${tenCo} phai la so nguyen >= 0: ${val}`);
    process.exit(2);
  }
  return n;
}

function docThamSo(argv) {
  const kq = {
    quaD1Sqlite: false,
    gioiHan: 0,
    nguong: 185,
    baoCaoPath: null,
    json: false,
    help: false,
  };
  const docVal = (i, tenCo) => {
    const val = argv[i];
    if (!val || val.startsWith('--')) {
      console.error(`LOI: thieu gia tri sau ${tenCo}`);
      process.exit(2);
    }
    return val;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') kq.help = true;
    else if (a === '--qua-d1-sqlite') kq.quaD1Sqlite = true;
    else if (a === '--json') kq.json = true;
    else if (a === '--gioi-han') kq.gioiHan = docSoNguyenKhongAm(docVal(++i, '--gioi-han'), '--gioi-han');
    else if (a.startsWith('--gioi-han=')) kq.gioiHan = docSoNguyenKhongAm(a.slice('--gioi-han='.length), '--gioi-han');
    else if (a === '--nguong') kq.nguong = docSoNguyenKhongAm(docVal(++i, '--nguong'), '--nguong');
    else if (a.startsWith('--nguong=')) kq.nguong = docSoNguyenKhongAm(a.slice('--nguong='.length), '--nguong');
    else if (a === '--bao-cao') kq.baoCaoPath = docVal(++i, '--bao-cao');
    else if (a.startsWith('--bao-cao=')) kq.baoCaoPath = a.slice('--bao-cao='.length);
    else {
      console.error(`LOI: co khong ho tro ${a}`);
      process.exit(2);
    }
  }
  return kq;
}

function kiemDuongDanAnToan(tepRa) {
  const raAbs = path.resolve(tepRa);
  const gocAbs = path.resolve(GOC_MAC_DINH);
  const dataAbs = path.join(gocAbs, 'data');
  if (
    raAbs === gocAbs
    || raAbs.startsWith(`${gocAbs}${path.sep}`)
    || raAbs === dataAbs
    || raAbs.startsWith(`${dataAbs}${path.sep}`)
  ) {
    console.error(`LOI: cam ghi bao cao doi chung vao repo hoac data/: ${raAbs}`);
    process.exit(2);
  }
  return raAbs;
}

function taoD1GiaLap(sqliteDb) {
  return {
    prepare(sql) {
      const stmt = sqliteDb.prepare(sql);
      let args = [];
      return {
        bind(...thamSo) {
          args = thamSo;
          return this;
        },
        async all() {
          return { results: stmt.all(...args), success: true };
        },
        async first() {
          const row = stmt.get(...args);
          return row === undefined ? null : row;
        },
        async run() {
          const info = stmt.run(...args);
          return { success: true, meta: info };
        },
      };
    },
  };
}

async function chay() {
  const opts = docThamSo(process.argv.slice(2));
  if (opts.help) {
    console.log('Dung: node scripts/cloudflare/doi-chung-song-song-5-dao.mjs [--qua-d1-sqlite] [--gioi-han N] [--nguong M] [--bao-cao <tep>] [--json]');
    process.exit(0);
  }
  const baoCaoAbs = opts.baoCaoPath ? kiemDuongDanAnToan(opts.baoCaoPath) : null;

  let goiTraTuyChon = null;
  let keHoachSql = null;
  let tmpDir = null;

  try {
    if (opts.quaD1Sqlite) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf3d1-'));
      const goiDir = path.join(tmpDir, 'goi');
      const sqlDir = path.join(tmpDir, 'sql');
      const pack = dongGoi5DaoCloudflare({ thuMucGoc: GOC_MAC_DINH, thuMucRa: goiDir, ngayThamChieu: '2026-12-09' });
      keHoachSql = xuatSqlD1Cho5Dao({ thuMucGoi: goiDir, thuMucSqlRa: sqlDir });

      const schemaSql = fs.readFileSync(path.join(sqlDir, 'schema-d1.sql'), 'utf8');
      const dbTheoDao = {};
      for (const daoId of Object.keys(SO_DO_5_DAO_CF)) {
        const sqlite = new DatabaseSync(':memory:');
        sqlite.exec(schemaSql);
        for (const rel of keHoachSql.dao[daoId].dsTep) {
          sqlite.exec(fs.readFileSync(path.join(sqlDir, daoId, rel), 'utf8'));
        }
        dbTheoDao[daoId] = taoD1GiaLap(sqlite);
      }

      const cuaWorker = (await import(pathToFileURL(path.join(GOC_MAC_DINH, 'cloudflare/5-dao/cua-worker.mjs')).href)).default;
      const daoWorker = (await import(pathToFileURL(path.join(GOC_MAC_DINH, 'cloudflare/5-dao/dao-worker.mjs')).href)).default;
      const cuaToken = 'doi-chung-cua-cf3';
      const daoToken = 'doi-chung-dao-cf3';
      const envCua = {
        BAN_DU_LIEU: pack.manifest.bundleSha,
        TAM_DUNG_PHEU: '0',
        CUA_BEARER_TOKEN: cuaToken,
        DAO_BEARER_TOKEN: daoToken,
      };
      for (const [daoId, def] of Object.entries(SO_DO_5_DAO_CF)) {
        for (const tk of def.taiKhoan) {
          envCua[tk] = {
            fetch: (req) => daoWorker.fetch(req, {
              DB: dbTheoDao[daoId],
              DAO_ID: daoId,
              TAI_KHOAN: tk,
              BAN_DU_LIEU: pack.manifest.bundleSha,
              DAO_BEARER_TOKEN: daoToken,
            }),
          };
        }
      }

      goiTraTuyChon = async (ten) => {
        const res = await cuaWorker.fetch(new Request('https://cua.example/tra', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${cuaToken}` },
          body: JSON.stringify({ ten, k: 3 }),
        }), envCua);
        return res.json();
      };
    }

    const kq = await doiChungSongSongBoChuan5Dao({
      thuMucGoc: GOC_MAC_DINH,
      gioiHanCa: opts.gioiHan,
      nguongToiThieu: opts.nguong,
      goiTraTuyChon,
    });

    const ketQuaOut = {
      ok: kq.dat,
      cheDo: opts.quaD1Sqlite ? 'QUA_D1_SQLITE_END_TO_END' : 'BO_NHO_CUC_BO',
      doiChung: kq,
      ...(keHoachSql ? {
        thongKeSql96Chuong: Object.fromEntries(
          Object.entries(keHoachSql.dao).map(([d, v]) => [d, { soDot: v.soDot, tongDong: v.tongDong, tongTep: v.tongTep, maxByteTep: v.maxByteTep }]),
        ),
      } : {}),
    };

    if (baoCaoAbs) {
      fs.mkdirSync(path.dirname(baoCaoAbs), { recursive: true });
      fs.writeFileSync(baoCaoAbs, `${JSON.stringify(ketQuaOut, null, 2)}\n`, 'utf8');
    }

    if (opts.json) {
      console.log(JSON.stringify(ketQuaOut, null, 2));
    } else {
      console.log(`${kq.dat ? 'PASS' : 'FAIL'} doi chung 5 dao: trungCf=${kq.trungCf}/${kq.tongCa}, trungNha=${kq.trungNha}/${kq.tongCa}, top5Cf=${kq.trungTop5Cf}/${kq.tongCa}, top1Cf=${kq.trungTop1Cf}/${kq.tongCa}`);
    }

    if (!kq.dat) process.exit(1);
  } finally {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

chay().catch((err) => {
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
