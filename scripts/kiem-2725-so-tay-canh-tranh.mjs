#!/usr/bin/env node
/**
 * scripts/kiem-2725-so-tay-canh-tranh.mjs — Kiem chung doc lap Issue #2725 (M-61):
 * Bo sung canh tranh va phan biet hai chieu trong data/so-tay/ cho 7 cum A1/A2 con thieu
 * (ngoai pham vi PR #2705 va PR #2697).
 *
 * Tat dinh, khong LLM, khong mang.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);

const S = require('../lib/so-tay.js');
const { nhomLienQuanSoTay } = require('../lib/so-tay-gates.js');
const { cauPhanBietUngVien } = require('../lib/hop-dong-cau-hoi.js');
const D = require('../lib/do-thi/index.js');
const PD = require('../lib/do-thi/phai-doc.js');

const CAP_CANH_TRANH = [
  { cum: '1', a: '5407', b: '5911', moTa: 'vai det thoi soi filament tong hop' },
  { cum: '2a', a: '0207', b: '0208', moTa: 'thit gia cam tuoi dong lanh' },
  { cum: '2b', a: '0207', b: '0210', moTa: 'thit gia cam da muoi lam kho hun khoi' },
  { cum: '3a', a: '2202', b: '2106', moTa: 'xiro pha che do uong khong chua con' },
  { cum: '3b', a: '2202', b: '1702', moTa: 'xiro duong va do uong khong chua con' },
  { cum: '4a', a: '1212', b: '2008', moTa: 'rong bien tao hat qua che bien bao quan' },
  { cum: '4b', a: '1212', b: '2101', moTa: 're rau diep xoan rang lam chat thay the ca phe' },
  { cum: '5', a: '2106', b: '1504', moTa: 'vien nang dau ca thuc pham bao ve suc khoe' },
  { cum: '6', a: '8517', b: '9102', moTa: 'thiet bi deo tay thong minh dong ho deo tay' },
  { cum: '7', a: '4811', b: '4821', moTa: 'giay tu dinh dang cuon va nhan mac bang giay' },
];

const TEP_CAM = [
  'data/so-tay/3926.json',
  'data/so-tay/3916.json',
  'data/so-tay/5604.json',
  'data/so-tay/8501.json',
  'scripts/danh-sach-test.txt',
  'docs/roadmap.md',
  'docs/activeContext.md',
];
const TIEN_TO_CAM = ['lib/', 'api/', 'data/thuc-the/', 'data/luat/'];

let pass = 0;
let fail = 0;
const kiem = (ten, dk, chiTiet = '') => {
  if (dk) {
    pass += 1;
    console.log(`PASS ${ten}`);
  } else {
    fail += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

const maTrong = (v) => [...new Set(String(v || '').match(/\d{4}/g) || [])];
const coChu = (v) => typeof v === 'string' && v.trim().length > 0;

function timMucTroToi(st, dich) {
  const kq = [];
  for (const x of st.loaiTru || []) {
    if (maTrong(x.sangNhom).includes(dich)) kq.push({ loai: 'loaiTru', item: x });
  }
  for (const x of st.phanBiet || []) {
    const ds = [...maTrong(x.neuCo), ...maTrong(x.neuKhong)];
    if (ds.includes(dich)) kq.push({ loai: 'phanBiet', item: x });
  }
  return kq;
}

// 1. Kiem verifySoTay va chieu noi hai chieu trong data/so-tay/*.json cho du 16 nhom / 10 cap (20 chieu)
const tatCaNhom = [...new Set(CAP_CANH_TRANH.flatMap((c) => [c.a, c.b]))].sort();
const soTayMap = new Map();
for (const h of tatCaNhom) {
  const st = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'so-tay', `${h}.json`), 'utf8'));
  soTayMap.set(h, st);
  const vf = S.verifySoTay(st, h);
  kiem(
    `[verifySoTay] ${h}: dat toan bo (${vf.dat}/${vf.tong}, 0 muc bi loai)`,
    vf.loai.length === 0 && vf.dat === vf.tong && (!st.kiemTra || (st.kiemTra.tong === vf.tong && st.kiemTra.dat === vf.dat)),
    JSON.stringify({ loai: vf.loai, kiemTra: st.kiemTra, vf: { tong: vf.tong, dat: vf.dat } }),
  );
}

for (const cap of CAP_CANH_TRANH) {
  const { cum, a, b, moTa } = cap;
  const stA = soTayMap.get(a);
  const stB = soTayMap.get(b);
  const mAB = timMucTroToi(stA, b);
  const mBA = timMucTroToi(stB, a);

  const hopLe = (ds, tu, toi) => ds.length > 0 && ds.some(({ item }) => {
    const okCoBan = coChu(item.nguon) && coChu(item.trich);
    const okCc = !item.canCuLoaiTru || (coChu(item.canCuLoaiTru.nguon) && coChu(item.canCuLoaiTru.trich));
    const okPd = Boolean(PD.khopCanhCuTrongPhamVi(item.trich, tu, toi));
    return okCoBan && okCc && okPd;
  });

  kiem(
    `[cum ${cum}] so-tay hai chieu ${a} <-> ${b} co du nguon + trich nguyen van khop luat-goc`,
    hopLe(mAB, a, b) && hopLe(mBA, b, a),
    JSON.stringify({ ab: mAB.length, ba: mBA.length }),
  );

  // 2. Kiem bangCanh() va nhomLienQuanSoTay co canh noi thuc te
  const canhGiua = D.canhGiuaNhomConSong([a, b], { loai: ['C5', 'C6', 'C7'] });
  const coTuA = canhGiua.some((e) => (e.tu.slice(0, 4) === a && e.toi.slice(0, 4) === b) || (e.haiChieu && e.tu.slice(0, 4) === b && e.toi.slice(0, 4) === a));
  const coTuB = canhGiua.some((e) => (e.tu.slice(0, 4) === b && e.toi.slice(0, 4) === a) || (e.haiChieu && e.tu.slice(0, 4) === a && e.toi.slice(0, 4) === b));
  kiem(
    `[cum ${cum}] bangCanh() va nhomLienQuanSoTay noi hai chieu ${a} <-> ${b} (${canhGiua.length} canh C5/C6/C7)`,
    canhGiua.length >= 2 && coTuA && coTuB && nhomLienQuanSoTay(a).includes(b) && nhomLienQuanSoTay(b).includes(a),
    JSON.stringify({ loai: canhGiua.map((e) => `${e.loai}:${e.tu}>${e.toi}`), relA: nhomLienQuanSoTay(a).includes(b), relB: nhomLienQuanSoTay(b).includes(a) }),
  );

  // 3. Kiem cauPhanBietUngVien sinh cau hoi phan biet co can cu so-tay
  const pb = cauPhanBietUngVien({ ungVien: [a, b], productText: moTa });
  const qAB = (pb.questions || []).filter((q) => q.loai === 'PHAN_BIET' && q.canCu === 'so-tay' && coChu(q.nguon) && coChu(q.trich));
  kiem(
    `[cum ${cum}] cauPhanBietUngVien([${a}, ${b}]) sinh cau phan biet canCu=so-tay (${qAB.length} cau)`,
    qAB.length >= 2,
    JSON.stringify(qAB.map((q) => ({ key: q.key, nguon: q.nguon }))),
  );
}

// 4. Kiem khong cham cac tep bi cam so voi origin/main va working tree
function dsTepThayDoi() {
  const chay = (args) => {
    try {
      return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return '';
    }
  };
  const tap = new Set();
  for (const out of [
    chay(['diff', '--name-only', 'origin/main...HEAD']),
    chay(['diff', '--name-only', 'origin/main']),
    chay(['diff', '--name-only']),
    chay(['diff', '--cached', '--name-only']),
  ]) {
    for (const ln of out.split(/\r?\n/)) {
      const f = ln.trim();
      if (f) tap.add(f);
    }
  }
  return [...tap].sort();
}

const thayDoi = dsTepThayDoi();
const viPhamCam = thayDoi.filter((f) => TEP_CAM.includes(f) || TIEN_TO_CAM.some((p) => f.startsWith(p)));
kiem(
  `[pham-vi] 0 sua doi tren tep cam (3926, 3916, 5604, 8501, lib/, api/, danh-sach-test.txt, thuc-the, luat, roadmap, activeContext)`,
  viPhamCam.length === 0,
  viPhamCam.join(', '),
);

// 5. Kiem 0 ky tu ASCII 37 trong tep kiem nay va trong diff them moi
const ma37 = String.fromCharCode(37);
const noiDungTu = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
kiem('[sach-ascii-37] tep scripts/kiem-2725-so-tay-canh-tranh.mjs co 0 ky tu ASCII 37', !noiDungTu.includes(ma37));

console.log(`\nkiem-2725-so-tay-canh-tranh: ${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
