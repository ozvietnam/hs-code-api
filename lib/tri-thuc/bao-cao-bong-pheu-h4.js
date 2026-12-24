'use strict';
/**
 * lib/tri-thuc/bao-cao-bong-pheu-h4.js — Tổng hợp số đo chạy bóng Phễu 7 kênh + Bộ đi bậc H4 (OZV-2779).
 *
 * Tách riêng khỏi bong-pheu-h4.js, cua-vao-pheu.js và bo-di-bac.js: CHỈ đọc node:fs, node:path và ../data-paths
 * để api/dataset.js không kéo lib/do-thi/ hay soTayNhom/soPn6 vào đồ thị require tĩnh (test-dau-noi & test-bang-canh).
 */
const fs = require('node:fs');
const path = require('node:path');
const { dataPath } = require('../data-paths');

const TEP_SHADOW = 'bong-pheu-7-kenh.jsonl';
const NGAY_BAO_CAO = /^\d{4}-\d{2}-\d{2}$/;
const TRAN_GOI_BYTE = 8 * 1024;
const CHI_PHI_KHONG_LLM = Object.freeze({ soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 });

/** Kiểm chế độ cờ HS_BONG_PHEU_7_KENH có phân biệt hoa/thường trên Object.keys(env). */
function cheDoCoBongPheu7Kenh(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_BONG_PHEU_7_KENH')) return 'off';
  const v = env === process.env
    ? String(process.env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase()
    : String(env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase();
  return v === 'shadow' ? 'shadow' : 'off';
}

function phanVi(mang, p) {
  if (!mang.length) return null;
  const s = [...mang].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

/**
 * Tổng hợp mảng dòng số đo bong-pheu-7-kenh.jsonl theo Luật L6/L7 (không dùng ký tự phần trăm).
 */
function tongHopBongPheu7Kenh(dsDong = [], { tu = null, den = null, benGoi = null, endpoint = null, daCoDuLieu = true } = {}) {
  const tapBenGoi = benGoi
    ? new Set(String(benGoi).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
    : null;
  const tapEndpoint = endpoint
    ? new Set(String(endpoint).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
    : null;
  const loc = (dsDong || []).filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const ngay = typeof r.ts === 'string' ? r.ts.slice(0, 10) : '';
    if (tu && (!ngay || ngay < tu)) return false;
    if (den && (!ngay || ngay > den)) return false;
    if (tapBenGoi && !tapBenGoi.has(String(r.benGoi || '').toLowerCase())) return false;
    if (tapEndpoint && !tapEndpoint.has(String(r.endpoint || 'classify').toLowerCase())) return false;
    return true;
  });

  const boQuaTheoLyDo = {};
  const theoBenGoi = {};
  const theoEndpoint = {};
  const phanBoTranBacB0 = {};
  const phanBoTrangThaiH4 = {};
  const dsMs = [];
  let msMax = null;
  let kichThuocPheuMax = null;
  let vuot8Kb = 0;
  let soLuotChay = 0;
  let soLuotLoi = 0;
  let soKetLuanBiPheuThuThach = 0;
  let soChot8SoKiemVetDat = 0;
  let mauSoCoMaCu = 0;
  let khopNhomPheu = 0;
  let khopNhomH4 = 0;
  let chot8KhopMaCu = 0;
  let soTraiNhomH4 = 0;
  const mauTraiNhom = [];
  // Số đo bản chất hàng hoá (ADR-0023). Mẫu số tách riêng: chỉ đếm lượt mà ô tương ứng đã đo được (khác null), theo L6 và L7.
  const banChat = { luotDoNetThuNam: 0, luotCoNetThuNam: 0, luotToiBuocDoiChieu: 0, luotCoThongBaoLechMa: 0, luotDaXepMuc: 0, luotSeDungChoSoat: 0, luotChiCanhBao: 0, tongThongBaoLechMa: 0, tongThongBaoBatSoat: 0, maDangChay: { luotDaDoiChieu: 0, luotCoThongBaoLechMa: 0, luotSeDungChoSoat: 0 } };

  for (const r of loc) {
    const bg = String(r.benGoi || 'khac');
    theoBenGoi[bg] = (theoBenGoi[bg] || 0) + 1;
    const ep = String(r.endpoint || 'classify');
    theoEndpoint[ep] = (theoEndpoint[ep] || 0) + 1;
    if (r.boQua) {
      boQuaTheoLyDo[r.boQua] = (boQuaTheoLyDo[r.boQua] || 0) + 1;
      continue;
    }
    if (r.ok === false) {
      soLuotLoi += 1;
      continue;
    }
    soLuotChay += 1;

    if (Number.isFinite(r.ms)) {
      dsMs.push(r.ms);
      if (msMax === null || r.ms > msMax) msMax = r.ms;
    }
    if (Number.isFinite(r.pheuKichThuoc)) {
      if (kichThuocPheuMax === null || r.pheuKichThuoc > kichThuocPheuMax) kichThuocPheuMax = r.pheuKichThuoc;
      if (r.pheuKichThuoc > TRAN_GOI_BYTE) vuot8Kb += 1;
    }

    const tranKey = Number.isInteger(r.tranBacB0) ? String(r.tranBacB0) : 'khong_ro';
    phanBoTranBacB0[tranKey] = (phanBoTranBacB0[tranKey] || 0) + 1;

    const h4Key = typeof r.h4TrangThai === 'string' && r.h4TrangThai ? r.h4TrangThai : 'khong_ro';
    phanBoTrangThaiH4[h4Key] = (phanBoTrangThaiH4[h4Key] || 0) + 1;

    if (r.ketLuanBiPheuThuThach === true) soKetLuanBiPheuThuThach += 1;

    if (typeof r.bcNetThuNam === 'boolean') { banChat.luotDoNetThuNam += 1; if (r.bcNetThuNam) banChat.luotCoNetThuNam += 1; }
    if (Number.isInteger(r.bcCuTbLech)) {
      banChat.maDangChay.luotDaDoiChieu += 1;
      if (r.bcCuTbLech > 0) banChat.maDangChay.luotCoThongBaoLechMa += 1;
      if (r.bcCuTbBatSoat > 0) banChat.maDangChay.luotSeDungChoSoat += 1;
    }
    if (r.bcDoiChieu === true) {
      banChat.luotToiBuocDoiChieu += 1;
      if (Number.isInteger(r.bcTbLech) && r.bcTbLech > 0) { banChat.luotCoThongBaoLechMa += 1; banChat.tongThongBaoLechMa += r.bcTbLech; }
      if (Number.isInteger(r.bcTbBatSoat)) {
        banChat.luotDaXepMuc += 1;
        banChat.tongThongBaoBatSoat += r.bcTbBatSoat;
        if (r.bcTbBatSoat > 0) banChat.luotSeDungChoSoat += 1;
        else if (Number.isInteger(r.bcTbLech) && r.bcTbLech > 0) banChat.luotChiCanhBao += 1;
      }
    }
    if (r.h4TrangThai === 'CHOT' && r.h4KiemVetDat === true) soChot8SoKiemVetDat += 1;

    if (r.cuNhom4) {
      mauSoCoMaCu += 1;
      if (r.khopNhomPheu === true) khopNhomPheu += 1;
      if (r.khopNhomH4 === true || (r.h4Nhom4 && r.h4Nhom4 === r.cuNhom4)) khopNhomH4 += 1;
      if (r.chot8KhopMaCu === true || (r.cuTopHs && r.h4MaChot === r.cuTopHs)) chot8KhopMaCu += 1;
      const trai = r.traiNhomH4 === true || (Boolean(r.h4Nhom4) && r.h4Nhom4 !== r.cuNhom4);
      if (trai) {
        soTraiNhomH4 += 1;
        if (mauTraiNhom.length < 20) {
          mauTraiNhom.push({
            ts: r.ts || null,
            benGoi: bg,
            cuTopHs: r.cuTopHs || null,
            h4TrangThai: r.h4TrangThai || null,
            h4MaChot: r.h4MaChot || null,
            tranBacB0: r.tranBacB0 ?? null,
          });
        }
      }
    }
  }

  const tyLeKhopNhomPheu = mauSoCoMaCu > 0
    ? Number((khopNhomPheu / mauSoCoMaCu).toFixed(4))
    : null;

  return {
    daCoDuLieu,
    trangThaiCo: cheDoCoBongPheu7Kenh(),
    boLoc: { tu: tu || null, den: den || null, benGoi: benGoi || null, endpoint: endpoint || null },
    soDong: loc.length,
    soLuotChay,
    soLuotLoi,
    boQuaTheoLyDo,
    theoBenGoi,
    theoEndpoint,
    phanBoTranBacB0,
    phanBoTrangThaiH4,
    soKetLuanBiPheuThuThach,
    tyLeKhopNhomPheu,
    soChot8SoKiemVetDat,
    soTraiNhomH4,
    kichThuocPheuMax,
    vuot8Kb,
    doiChieuDongCoCu: {
      mauSoCoMaCu,
      khopNhomPheu,
      khopNhomH4,
      chot8KhopMaCu,
      traiNhomH4: soTraiNhomH4,
      mauTraiNhom,
    },
    banChat,
    chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
    ms: {
      trungVi: phanVi(dsMs, 0.5),
      p95: phanVi(dsMs, 0.95),
      lonNhat: msMax,
    },
  };
}

/** Đọc tệp số đo hiện có trên đĩa và trả báo cáo tổng hợp cho GET /api/admin/bong-pheu-7-kenh. */
function baoCaoBongPheu7Kenh({ tu = null, den = null, benGoi = null, endpoint = null } = {}) {
  const tep = dataPath(TEP_SHADOW);
  if (!fs.existsSync(tep)) {
    return tongHopBongPheu7Kenh([], { tu, den, benGoi, endpoint, daCoDuLieu: false });
  }
  const dong = [];
  try {
    const raw = fs.readFileSync(tep, 'utf8');
    for (const line of raw.split('\n')) {
      const s = line.trim();
      if (!s) continue;
      try { dong.push(JSON.parse(s)); } catch { /* bỏ dòng lỗi cấu trúc */ }
    }
  } catch {
    return tongHopBongPheu7Kenh([], { tu, den, benGoi, endpoint, daCoDuLieu: false });
  }
  return tongHopBongPheu7Kenh(dong, { tu, den, benGoi, endpoint, daCoDuLieu: true });
}

module.exports = {
  TEP_SHADOW,
  NGAY_BAO_CAO,
  TRAN_GOI_BYTE,
  CHI_PHI_KHONG_LLM,
  tongHopBongPheu7Kenh,
  baoCaoBongPheu7Kenh,
};
