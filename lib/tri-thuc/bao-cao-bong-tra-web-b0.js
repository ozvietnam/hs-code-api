'use strict';
/**
 * lib/tri-thuc/bao-cao-bong-tra-web-b0.js — Tổng hợp số đo chạy bóng tra web Bước 0 (#1830 P1a, HS_BUOC_0_TRA_WEB).
 *
 * Tách riêng khỏi tra-web-buoc-0.js và cua-vao-pheu.js: CHỈ nạp node:fs, node:path và ../data-paths
 * để api/dataset.js không kéo lib/do-thi/, soTayNhom hay module mạng/LLM vào bao đóng require tĩnh.
 */
const fs = require('node:fs');
const path = require('node:path');
const { dataPath } = require('../data-paths');

const TEP_SHADOW_TRA_WEB = 'bong-buoc-0-tra-web.jsonl';
const NGAY_BAO_CAO = /^\d{4}-\d{2}-\d{2}$/;
const KENH_HOP_LE = new Set(['searxng', 'minimax', 'oz_b0_tra', 'glm', 'khong_kenh']);

/** Kiểm chế độ cờ HS_BUOC_0_TRA_WEB có phân biệt hoa/thường trên Object.keys(env). */
function cheDoCoTraWebBuoc0(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_BUOC_0_TRA_WEB')) return 'off';
  const raw = env === process.env ? process.env.HS_BUOC_0_TRA_WEB : env.HS_BUOC_0_TRA_WEB;
  const v = String(raw || 'off').trim().toLowerCase();
  if (v === 'on' || v === '1' || v === 'true' || v === 'yes') return 'on';
  if (v === 'shadow' || v === 'bong') return 'shadow';
  return 'off';
}

function phanVi(mang, p) {
  if (!mang.length) return null;
  const s = [...mang].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

function danhSachKenhCuaDong(r) {
  const ds = new Set();
  if (Array.isArray(r.kenhDaDung)) {
    for (const k of r.kenhDaDung) {
      const s = String(k || '').trim().toLowerCase();
      if (s) ds.add(s);
    }
  }
  if (r.daGoiGlm === true) ds.add('glm');
  if (ds.size === 0) ds.add('khong_kenh');
  return [...ds];
}

/**
 * Tổng hợp mảng dòng số đo bong-buoc-0-tra-web.jsonl theo Luật L6/L7 (không ký tự phần trăm, không văn bản khách thô).
 */
function tongHopBongTraWebBuoc0(dsDong = [], { tu = null, den = null, kenh = null, daCoDuLieu = true } = {}) {
  const tapKenh = kenh
    ? new Set(String(kenh).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
    : null;

  const loc = (dsDong || []).filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const moc = typeof r.thoiDiem === 'string' ? r.thoiDiem : (typeof r.ts === 'string' ? r.ts : '');
    const ngay = moc.slice(0, 10);
    if (tu && (!ngay || ngay < tu)) return false;
    if (den && (!ngay || ngay > den)) return false;
    if (tapKenh) {
      const dsK = danhSachKenhCuaDong(r);
      if (!dsK.some((k) => tapKenh.has(k))) return false;
    }
    return true;
  });

  const theoKenh = { searxng: 0, minimax: 0, oz_b0_tra: 0, glm: 0, khong_kenh: 0 };
  const failOpenTheoLyDo = {};
  const phanBoTranBacTruoc = {};
  const phanBoTranBacSau = {};
  const phanBoNetBoSung = {};

  let soCaFailOpen = 0;
  let truocDu2BanChat = 0;
  let sauDu2BanChat = 0;
  let tuDuNhoTraWeb = 0;
  let vanPhaiHoiKhach = 0;
  let coThuongHieu = 0;
  let coModel = 0;
  let soCaCoNguonXacMinh = 0;
  let tongNguonXacMinh = 0;
  let netSaiBiChan = 0;
  let tongTienLeBiChan = 0;

  const dsMs = [];
  const dsSearxngMs = [];
  const dsMinimaxMs = [];
  const dsOzB0TraMs = [];
  let msMax = null;

  for (const r of loc) {
    for (const k of danhSachKenhCuaDong(r)) {
      const khoa = KENH_HOP_LE.has(k) ? k : 'khong_kenh';
      theoKenh[khoa] = (theoKenh[khoa] || 0) + 1;
    }

    const lyDoFo = typeof r.lyDoFailOpen === 'string' && r.lyDoFailOpen.trim()
      ? r.lyDoFailOpen.trim().slice(0, 80)
      : (typeof r.loiHoacQuaGio === 'string' && r.loiHoacQuaGio.trim() ? r.loiHoacQuaGio.trim().slice(0, 80) : null);
    const laFailOpen = r.failOpen === true || Boolean(lyDoFo);
    if (laFailOpen) {
      soCaFailOpen += 1;
      const khoaLyDo = lyDoFo || 'KHONG_RO';
      failOpenTheoLyDo[khoaLyDo] = (failOpenTheoLyDo[khoaLyDo] || 0) + 1;
    }

    if (r.coThuongHieu === true) coThuongHieu += 1;
    if (r.coModel === true) coModel += 1;
    if (r.truocDu2BanChat === true) truocDu2BanChat += 1;
    if (r.sauDu2BanChat === true) sauDu2BanChat += 1;
    if (r.tuDuNhờTraWeb === true || r.tuDuNhoTraWeb === true) tuDuNhoTraWeb += 1;
    if (r.vanPhaiHoiKhach === true) vanPhaiHoiKhach += 1;

    const tbTruoc = Number.isInteger(r.tranBacTruoc) ? String(r.tranBacTruoc) : 'khong_ro';
    phanBoTranBacTruoc[tbTruoc] = (phanBoTranBacTruoc[tbTruoc] || 0) + 1;
    const tbSau = Number.isInteger(r.tranBacSau) ? String(r.tranBacSau) : 'khong_ro';
    phanBoTranBacSau[tbSau] = (phanBoTranBacSau[tbSau] || 0) + 1;

    const soNguon = Number.isFinite(r.soNguonXacMinh) && r.soNguonXacMinh > 0 ? Math.floor(r.soNguonXacMinh) : 0;
    if (soNguon > 0) {
      soCaCoNguonXacMinh += 1;
      tongNguonXacMinh += soNguon;
    }
    if (r.netSaiBiChan === true) netSaiBiChan += 1;
    if (Number.isFinite(r.soTienLeBiChan) && r.soTienLeBiChan > 0) {
      tongTienLeBiChan += Math.floor(r.soTienLeBiChan);
    }

    if (Array.isArray(r.netBoSung)) {
      for (const n of r.netBoSung) {
        const key = String(n || '').trim();
        if (key) phanBoNetBoSung[key] = (phanBoNetBoSung[key] || 0) + 1;
      }
    }

    if (Number.isFinite(r.ms)) {
      dsMs.push(r.ms);
      if (msMax === null || r.ms > msMax) msMax = r.ms;
    }
    const tg = r.thoiGianTungChangMs;
    if (tg && typeof tg === 'object') {
      if (Number.isFinite(tg.searxngTimMs) && tg.searxngTimMs > 0) dsSearxngMs.push(tg.searxngTimMs);
      if (Number.isFinite(tg.minimaxTimMs) && tg.minimaxTimMs > 0) dsMinimaxMs.push(tg.minimaxTimMs);
      if (Number.isFinite(tg.ozB0TraMs) && tg.ozB0TraMs > 0) dsOzB0TraMs.push(tg.ozB0TraMs);
    }
  }

  const soDong = loc.length;
  const tyLeFailOpen = soDong > 0 ? Number((soCaFailOpen / soDong).toFixed(4)) : null;

  return {
    daCoDuLieu,
    trangThaiCo: cheDoCoTraWebBuoc0(),
    boLoc: { tu: tu || null, den: den || null, kenh: kenh || null },
    soDong,
    theoKenh,
    failOpen: {
      soCaFailOpen,
      tyLeFailOpen,
      theoLyDo: failOpenTheoLyDo,
    },
    banChat: {
      coThuongHieu,
      coModel,
      truocDu2BanChat,
      sauDu2BanChat,
      tuDuNhoTraWeb,
      vanPhaiHoiKhach,
      phanBoTranBacTruoc,
      phanBoTranBacSau,
    },
    anToan: {
      soCaCoNguonXacMinh,
      tongNguonXacMinh,
      netSaiBiChan,
      tongTienLeBiChan,
      phanBoNetBoSung,
    },
    ms: {
      trungVi: phanVi(dsMs, 0.5),
      p95: phanVi(dsMs, 0.95),
      lonNhat: msMax,
      searxngTimTrungVi: phanVi(dsSearxngMs, 0.5),
      minimaxTimTrungVi: phanVi(dsMinimaxMs, 0.5),
      ozB0TraTrungVi: phanVi(dsOzB0TraMs, 0.5),
    },
  };
}

/** Đọc tệp số đo hiện có trên đĩa và trả báo cáo tổng hợp cho GET /api/admin/bong-buoc-0-tra-web. */
function baoCaoBongTraWebBuoc0({ tu = null, den = null, kenh = null } = {}) {
  const tep = dataPath(TEP_SHADOW_TRA_WEB);
  let dsDong = [];
  let daCoDuLieu = false;
  try {
    if (fs.existsSync(tep)) {
      const raw = fs.readFileSync(tep, 'utf8');
      for (const line of raw.split('\n')) {
        const s = line.trim();
        if (!s) continue;
        try { dsDong.push(JSON.parse(s)); } catch { /* bỏ qua dòng lỗi */ }
      }
      daCoDuLieu = dsDong.length > 0;
    }
  } catch {
    dsDong = [];
    daCoDuLieu = false;
  }
  const bc = tongHopBongTraWebBuoc0(dsDong, { tu, den, kenh, daCoDuLieu });
  return { ...bc, tep: path.basename(tep) };
}

module.exports = {
  TEP_SHADOW_TRA_WEB,
  NGAY_BAO_CAO,
  cheDoCoTraWebBuoc0,
  tongHopBongTraWebBuoc0,
  baoCaoBongTraWebBuoc0,
};
