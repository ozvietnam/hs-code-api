// lib/tri-thuc/dau-doc-cau-hoi/ban-do-4so.js — Đầu đọc BAN_DO_4SO cho cửa hợp nhất S8 (ADR-0019).
// Đọc data/do-thi/ban-do-4so/<h4.json> cho các nhóm 4 số khác nhau trong ungVien.
// Giữ nguyên độ tin gốc (nguonLoai || 'AI_NHAP') để câu chưa duyệt vào cửa được đếm và bị lọc NGUON_CHUA_DUYET.
// Thuần tất định, 0 lượt LLM, không nạp lib/do-thi/, không ghi.
'use strict';

const crypto = require('crypto');
const { dataReadPath } = require('../../data-paths');
const khoTep = require('../../kho-tep');
const { tacDongThueGiua } = require('../../hop-dong-cau-hoi');
const { ganVaiTroCauHoi } = require('../phan-vai-cau-hoi');

const NGUON = 'BAN_DO_4SO';
const DAI_CAU_TOI_DA = 600;

const mang = (x) => (Array.isArray(x) ? x : []);
const so = (x) => String(x == null ? '' : x).replace(/\D/g, '');
const bam8 = (x) => crypto.createHash('sha256').update(String(x || '')).digest('hex').slice(0, 8);

const _cache = new Map();
function docBanDo4So(h4) {
  if (!/^\d{4}$/.test(h4)) return null;
  const rel = `do-thi/ban-do-4so/${h4}.json`;
  const p = dataReadPath(rel);
  if (_cache.has(p)) return _cache.get(p);
  let v = null;
  try { v = JSON.parse(khoTep.docTep(rel, p)); } catch { v = null; }
  _cache.set(p, v && typeof v === 'object' ? v : null);
  return _cache.get(p);
}

function khoaCanh(h4, den, c) {
  return `banDo4So:${[h4, den].sort().join('|')}:${bam8(`${h4}|${(c && c.dacDiem) || ''}|${(c && c.neu) || ''}`)}`;
}

/** Đầu đọc BAN_DO_4SO: ({ ungVien, moTa }) => { cau[], biLoc[] }. */
function dauDocBanDo4So({ ungVien = [] } = {}) {
  const cau = [];
  const biLoc = [];
  const h4s = [...new Set(mang(ungVien).map(so).filter((m) => m.length >= 4).map((m) => m.slice(0, 4)))];
  if (h4s.length < 2) return { cau, biLoc };
  const h4Set = new Set(h4s);

  for (const h4 of h4s) {
    const d = docBanDo4So(h4);
    if (!d || d.chamCheo === 'BO') continue;
    const doTin = d.nguonLoai || 'AI_NHAP';

    for (const c of mang(d.canh)) {
      if (!c || typeof c !== 'object') continue;
      const den = so(c.den).slice(0, 4);
      if (den.length !== 4 || den === h4 || !h4Set.has(den)) continue;

      const khoa = khoaCanh(h4, den, c);
      const thi = so(c.thi).slice(0, 4);
      const thiKia = so(c.thiKia).slice(0, 4);
      const nhanhHopLe = (thi === h4 && thiKia === den) || (thi === den && thiKia === h4);
      const noiDung = String(c.dacDiem || '').trim().slice(0, DAI_CAU_TOI_DA);
      const neu = String(c.neu || '').trim();
      const conNeu = String(c.conNeu || '').trim();

      if (!nhanhHopLe || !noiDung || !neu || !conNeu) {
        biLoc.push({ khoa, nguon: NGUON, lyDo: 'KHONG_RO_NHANH' });
        continue;
      }
      if (noiDung.includes('→')) {
        biLoc.push({ khoa, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
        continue;
      }

      const canCuCau = mang(c.canCu)
        .filter((x) => x && String(x.trich || '').trim())
        .map((x) => ({ nguon: String(x.nguon || ''), trich: String(x.trich).trim() }));

      const pb = [h4, den].sort();
      const luaChon = [
        { value: 'NEU', labelVi: neu, giu: [thi] },
        { value: 'CON_NEU', labelVi: conNeu, giu: [thiKia] },
      ];
      const vai = ganVaiTroCauHoi({ khoa, noiDung, luaChon });
      const thue = tacDongThueGiua(pb);

      cau.push({
        khoa,
        nguon: NGUON,
        doTin,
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

module.exports = { dauDocBanDo4So, docBanDo4So, khoaCanh };
