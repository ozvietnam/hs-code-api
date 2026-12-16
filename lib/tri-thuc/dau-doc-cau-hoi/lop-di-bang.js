// lib/tri-thuc/dau-doc-cau-hoi/lop-di-bang.js — Đầu đọc LOP_DI_BANG cho cửa hợp nhất S8 (ADR-0019).
// Đọc data/ho-so-ma/lop-di-bang/<ch>/cau-khach.jsonl và cây data/luat-goc/bieu.jsonl (nạp một lần)
// để giải nút :td* và nút 5/7 số về tiền tố mã thuần số; chỉ đổi khuôn, 0 lượt LLM, không ghi.
'use strict';

const crypto = require('crypto');
const { dataReadPath } = require('../../data-paths');
const khoTep = require('../../kho-tep');
const { tacDongThueGiua } = require('../../hop-dong-cau-hoi');
const { ganVaiTroCauHoi } = require('../phan-vai-cau-hoi');

const NGUON = 'LOP_DI_BANG';
const DO_TIN = 'AI_DA_KIEM';
const DAI_CAU_TOI_DA = 600;
const RE_NUT_SO = /^bieu:(\d{4,8})$/;
const RE_NUT_TD = /^bieu:\d{4,8}(?::td\d+)+$/;
const RE_NUT_CHUONG = /^chuong:(\d{2})$/;

const mang = (x) => (Array.isArray(x) ? x : []);
const so = (x) => String(x == null ? '' : x).replace(/\D/g, '');
const bam8 = (x) => crypto.createHash('sha256').update(String(x || '')).digest('hex').slice(0, 8);

const _bieuCache = new Map();
function cayBieu() {
  const p = dataReadPath('luat-goc/bieu.jsonl');
  if (_bieuCache.has(p)) return _bieuCache.get(p);
  const conTheoCha = new Map();
  try {
    const raw = khoTep.docTep('luat-goc/bieu.jsonl', p, { toanCuc: true });
    for (const dong of raw.split('\n')) {
      if (!dong.trim()) continue;
      let o = null;
      try { o = JSON.parse(dong); } catch { continue; }
      if (!o || !o.id || !o.cha) continue;
      let ds = conTheoCha.get(o.cha);
      if (!ds) { ds = []; conTheoCha.set(o.cha, ds); }
      ds.push(o.id);
    }
  } catch { /* thiếu tệp → cây rỗng */ }
  _bieuCache.set(p, conTheoCha);
  return conTheoCha;
}

/** Giải một id nút của lop-di-bang (bieu:<4..8 số> hoặc bieu:<4..8 số>:td*) thành các tiền tố mã thuần số gần nhất. */
function giaiNut(nut, conTheoCha = cayBieu()) {
  const s = String(nut || '').trim();
  const mSo = RE_NUT_SO.exec(s);
  if (mSo) return [mSo[1]];
  if (!RE_NUT_TD.test(s)) return [];
  const hang = [s];
  const daTham = new Set([s]);
  const tim = [];
  while (hang.length) {
    const cur = hang.shift();
    for (const kid of conTheoCha.get(cur) || []) {
      if (daTham.has(kid)) continue;
      daTham.add(kid);
      const mk = RE_NUT_SO.exec(kid);
      if (mk) tim.push(mk[1]);
      else hang.push(kid);
    }
  }
  return [...new Set(tim)].sort();
}

const _chuongCache = new Map();
function docCauKhachChuong(ch) {
  if (!/^\d{2}$/.test(ch)) return [];
  const rel = `ho-so-ma/lop-di-bang/${ch}/cau-khach.jsonl`;
  const p = dataReadPath(rel);
  if (_chuongCache.has(p)) return _chuongCache.get(p);
  const ds = [];
  try {
    const raw = khoTep.docTep(rel, p);
    for (const dong of raw.split('\n')) {
      if (!dong.trim()) continue;
      try {
        const r = JSON.parse(dong);
        if (r && typeof r === 'object') ds.push(r);
      } catch { /* bỏ qua dòng lỗi JSON */ }
    }
  } catch { /* chương chưa có tệp cau-khach.jsonl */ }
  _chuongCache.set(p, ds);
  return ds;
}

function khoaBanGhi(r) {
  return `lopDiBang:${String(r.nut || '')}:${bam8(`${r.truc || ''}|${r.cau || ''}`)}`;
}

function tienToNutGoc(nut, conTheoCha) {
  const s = String(nut || '').trim();
  const mCh = RE_NUT_CHUONG.exec(s);
  if (mCh) return [mCh[1]];
  return giaiNut(s, conTheoCha);
}

/** Đầu đọc LOP_DI_BANG: ({ ungVien, moTa }) => { cau[], biLoc[] }. */
function dauDocLopDiBang({ ungVien = [] } = {}) {
  const cau = [];
  const biLoc = [];
  const uv = [...new Set(mang(ungVien).map(so).filter((m) => m.length >= 4))];
  if (uv.length < 2) return { cau, biLoc };

  const conTheoCha = cayBieu();
  const cacChuong = [...new Set(uv.map((m) => m.slice(0, 2)))].sort();

  for (const ch of cacChuong) {
    const ds = docCauKhachChuong(ch);
    if (!ds.length) continue;
    for (const r of ds) {
      const tienToGoc = tienToNutGoc(r.nut, conTheoCha);
      const uvTrongNut = tienToGoc.length
        ? uv.filter((u) => tienToGoc.some((p) => u.startsWith(p)))
        : [];
      if (uvTrongNut.length < 2) continue;

      const khoa = khoaBanGhi(r);
      const lcRaw = mang(r.luaChon);
      if (!lcRaw.length) continue;

      let khongRoNhanh = false;
      const cacLc = [];
      for (const lc of lcRaw) {
        const prefixes = giaiNut(lc && lc.nut, conTheoCha);
        if (!prefixes.length) {
          khongRoNhanh = true;
          break;
        }
        const khop = uv.filter((u) => prefixes.some((p) => u.startsWith(p)));
        cacLc.push({ lc, khop });
      }
      if (khongRoNhanh) {
        biLoc.push({ khoa, nguon: NGUON, lyDo: 'KHONG_RO_NHANH' });
        continue;
      }

      const lcCoKhop = cacLc.filter((x) => x.khop.length > 0);
      const pb = [...new Set(lcCoKhop.flatMap((x) => x.khop))].sort();
      if (pb.length < 2 || lcCoKhop.length < 2) continue;

      const noiDung = String(r.cau || '').trim().slice(0, DAI_CAU_TOI_DA);
      if (!noiDung) continue;
      if (noiDung.includes('→')) {
        biLoc.push({ khoa, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
        continue;
      }

      const theoNhan = new Map();
      for (const x of lcCoKhop) {
        const nhan = String((x.lc && x.lc.nhan) || '').trim();
        if (!nhan) continue;
        let tap = theoNhan.get(nhan);
        if (!tap) { tap = new Set(); theoNhan.set(nhan, tap); }
        for (const u of x.khop) tap.add(u);
      }

      const luaChon = [...theoNhan.entries()]
        .map(([labelVi, tap], idx) => ({
          value: `LC_${idx + 1}`,
          labelVi,
          giu: [...tap].sort(),
        }))
        .filter((o) => o.giu.length > 0);

      const canCuCau = mang(r.canCu)
        .filter((x) => x && String(x.trich || '').trim())
        .map((x) => ({ nguon: String(x.nguon || ''), trich: String(x.trich).trim() }));

      const vai = ganVaiTroCauHoi({ khoa, noiDung, luaChon });
      const thue = tacDongThueGiua(pb);

      cau.push({
        khoa,
        nguon: NGUON,
        doTin: DO_TIN,
        noiDung,
        ungVienPhanBiet: pb,
        luaChon,
        canCuCau,
        vaiTroNguoiTraLoi: vai.vaiTroNguoiTraLoi,
        hinhThucThuThap: vai.hinhThucThuThap,
        ...(thue ? { tacDongThue: thue } : {}),
      });
    }
  }

  return { cau, biLoc };
}

module.exports = { dauDocLopDiBang, giaiNut, khoaBanGhi, docCauKhachChuong, cayBieu };
