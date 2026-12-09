#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const GOC = path.resolve(path.dirname(__filename), '..');
const require = createRequire(import.meta.url);
const KY_TU_CAM = String.fromCharCode(37);
const RE_OZ_EXPORT = /(^|[\\/])data[\\/]oz-export([\\/]|$)/i;

const sachChu = (s) => (s.includes(KY_TU_CAM) ? s.split(KY_TU_CAM).join(' phan tram') : s);
const chuanSo = (v) => (process.platform === 'win32' ? v.toLowerCase() : v);
const docJsonl = (p) => fs.readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean).map((d) => JSON.parse(d));

function chuanThuc(p) {
  let cur = path.resolve(String(p || ''));
  const duoi = [];
  while (!fs.existsSync(cur)) {
    const cha = path.dirname(cur);
    if (cha === cur) break;
    duoi.unshift(path.basename(cur));
    cur = cha;
  }
  const gocThuc = fs.existsSync(cur) ? fs.realpathSync.native(cur) : cur;
  return path.join(gocThuc, ...duoi);
}

export function docThamSo(argv = []) {
  const kq = { coLo: 25, songSong: 1, tiepTuc: false };
  const khoa = { '--vao': 'vao', '--ra': 'ra', '--tom-tat': 'tomTat', '--co-lo': 'coLo', '--song-song': 'songSong' };
  for (let i = 0; i < argv.length; i += 1) {
    const tok = String(argv[i] || '');
    if (tok === '--tiep-tuc') { kq.tiepTuc = true; continue; }
    const eq = tok.indexOf('=');
    const ten = khoa[eq >= 0 ? tok.slice(0, eq) : tok];
    if (!ten) continue;
    const v = eq >= 0 ? tok.slice(eq + 1) : argv[++i];
    kq[ten] = (ten === 'coLo' || ten === 'songSong') ? Math.max(1, Number(v) || 1) : String(v || '');
  }
  return kq;
}

export function kiemDuongDanAnToan(dsDuongDan, gocRepo = GOC) {
  const gocThuc = chuanThuc(gocRepo);
  const rawLs = execFileSync('git', ['ls-files'], { cwd: gocThuc, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const tapGit = new Set(rawLs.split(/\r?\n/).filter(Boolean).map((f) => chuanSo(f.replace(/\\/g, '/'))));
  for (const p of dsDuongDan) {
    if (!p) throw new Error('THIEU_DUONG_DAN_BAT_BUOC');
    const pAbs = path.resolve(String(p));
    const pThuc = chuanThuc(pAbs);
    if (RE_OZ_EXPORT.test(pAbs) || RE_OZ_EXPORT.test(pThuc)) throw new Error(`CAM_DUONG_DAN_RIENG_TU: ${p}`);
    const rel = path.relative(chuanSo(gocThuc), chuanSo(pThuc));
    if (tapGit.has(chuanSo(rel.replace(/\\/g, '/')))) throw new Error(`CAM_TEP_TRONG_GIT: ${p}`);
    if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) throw new Error(`CAM_TEP_TRONG_THU_MUC_KHO: ${p}`);
  }
}

export async function chayLoHauKiemToKhai(thamSo = {}, tuyChon = {}) {
  const t0 = Date.now();
  const { vao, ra, tomTat, tiepTuc = false } = thamSo;
  const coLo = Math.max(1, Number(thamSo.coLo) || 25);
  const songSong = Math.max(1, Number(thamSo.songSong) || 1);
  if (!vao || !ra || !tomTat) throw new Error('THIEU_THAM_SO: can --vao, --ra va --tom-tat');
  kiemDuongDanAnToan([vao, ra, tomTat], tuyChon.gocRepo || GOC);

  for (const f of [ra, tomTat]) fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true });
  const ketQuaCu = (tiepTuc && fs.existsSync(ra)) ? docJsonl(ra) : [];
  if (!tiepTuc || !fs.existsSync(ra)) fs.writeFileSync(ra, '', 'utf8');

  const daXong = new Set(ketQuaCu.map((r) => String(r.stt)));
  const dsVao = docJsonl(vao).map((d, idx) => ({ ...d, stt: d.stt ?? (idx + 1) }));
  const canChay = tiepTuc ? dsVao.filter((d) => !daXong.has(String(d.stt))) : dsVao;

  const { hauKiemLoToKhaiThamChieu } = require(path.join(GOC, 'lib/tri-thuc/hau-kiem-to-khai-tham-chieu.js'));
  const ketQuaMoi = [];
  let soLoDaChay = 0;
  for (let i = 0; i < canChay.length; i += coLo) {
    const kqMe = await hauKiemLoToKhaiThamChieu(canChay.slice(i, i + coLo), { songSong, ...(tuyChon.tuyChonHauKiem || {}) });
    const dongRa = Array.isArray(kqMe.ketQuaTungDong) ? kqMe.ketQuaTungDong : [];
    const buf = dongRa.map((r) => sachChu(JSON.stringify(r))).join('\n') + (dongRa.length ? '\n' : '');
    if (buf) fs.appendFileSync(ra, buf, 'utf8');
    ketQuaMoi.push(...dongRa);
    soLoDaChay += 1;
  }

  let soKhop = 0; let soLech = 0; let soThieuDuKien = 0; let soUngVienTuDienChuan = 0;
  const tatCa = [...ketQuaCu, ...ketQuaMoi];
  for (const r of tatCa) {
    if (r.o === 'KHOP') soKhop += 1;
    else if (r.o === 'LECH') soLech += 1;
    else soThieuDuKien += 1;
    if (r.ungVienTuDienChuan) soUngVienTuDienChuan += 1;
  }
  const banTomTat = {
    tongDong: tatCa.length, soKhop, soLech, soThieuDuKien, soUngVienTuDienChuan,
    soDongMoiChay: ketQuaMoi.length, soDongBoQuaTiepTuc: ketQuaCu.length, soLoDaChay, coLo, thoiGianMs: Date.now() - t0,
  };
  fs.writeFileSync(tomTat, sachChu(JSON.stringify(banTomTat, null, 2) + '\n'), 'utf8');
  return banTomTat;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  chayLoHauKiemToKhai(docThamSo(process.argv.slice(2)))
    .then((tt) => console.log(sachChu(JSON.stringify(tt))))
    .catch((err) => { console.error(sachChu(String(err?.message || err))); process.exit(1); });
}
