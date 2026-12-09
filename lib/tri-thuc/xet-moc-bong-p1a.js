'use strict';
/**
 * lib/tri-thuc/xet-moc-bong-p1a.js — Bộ đánh giá hợp nhất mốc xét chạy bóng 3 luồng P1a (2026-12-14):
 *   1. H3: HS_BONG_TRI_THUC_E_A (bong-tri-thuc-e-a.jsonl / GET /api/admin/bong-tri-thuc-e-a)
 *   2. H4: HS_BONG_PHEU_7_KENH (bong-pheu-7-kenh.jsonl / GET /api/admin/bong-pheu-7-kenh)
 *   3. Bước 0 tra web: HS_BUOC_0_TRA_WEB (bong-buoc-0-tra-web.jsonl / GET /api/admin/bong-buoc-0-tra-web)
 *
 * Luật L1 + L5 + L6 + L7:
 *   - Thuần đọc số đo ẩn danh và đánh giá tiêu chí bật/tắt của data/luat/bang-co.json; 0 đổi hành vi LLM,
 *     0 gọi LLM mới, 0 tạo cờ môi trường mới, 0 dùng ký tự phần trăm ASCII, 0 lộ khóa quản trị trong lỗi hay đầu ra.
 *   - Đọc đĩa cục bộ độc lập trên origin/main (tự đọc bong-buoc-0-tra-web.jsonl khi chưa có bao-cao-bong-tra-web-b0.js,
 *     hoặc ủy quyền khi tệp đó đã gộp) và hỗ trợ đọc từ xa qua 3 cửa quản trị /api/admin/*.
 */
const fs = require('node:fs');
const path = require('node:path');
const { dataPath } = require('../data-paths');
const { baoCaoBongEA, cheDoBongTriThucEA, NGAY_BAO_CAO } = require('./bong-e-a');
const { baoCaoBongPheu7Kenh } = require('./bao-cao-bong-pheu-h4');

const MOC_XET_P1A = '2026-12-14';
const TEP_SHADOW_TRA_WEB = 'bong-buoc-0-tra-web.jsonl';
const NGUONG_LUOT_CHAY_TOI_THIEU = 67;
const NGUONG_LUOT_B0_TOI_THIEU = 20;
const NGUONG_TY_LE_LOI_TOI_DA = 0.05;
const NGUONG_P95_B0_MS = 2800;
const TRAN_GOI_BYTE = 8 * 1024;

const KET_LUAN_LUONG = Object.freeze({
  SAN_SANG_XET_BAT: 'SAN_SANG_XET_BAT',
  DANG_THU_THAP: 'DANG_THU_THAP',
  CHUA_BAT_CO: 'CHUA_BAT_CO',
  CHUA_CO_ENDPOINT: 'CHUA_CO_ENDPOINT',
  VI_PHAM_TIEU_CHI_TAT: 'VI_PHAM_TIEU_CHI_TAT',
});

const KET_LUAN_CHUNG = Object.freeze({
  SAN_SANG_XET_BAT: 'SAN_SANG_XET_BAT',
  DANG_THU_THAP: 'DANG_THU_THAP',
  CHUA_BAT_DU_3_CO: 'CHUA_BAT_DU_3_CO',
  VI_PHAM_TIEU_CHI_TAT: 'VI_PHAM_TIEU_CHI_TAT',
});

const TAP_ENDPOINT_H4_HOP_LE = Object.freeze(['classify', 'suggest', 'suggest_batch']);

/** Chuẩn hóa và kiểm tra bộ lọc endpoint của luồng H4 (classify, suggest, suggest_batch). */
function chuanHoaEndpointH4(raw) {
  if (raw === null || raw === undefined) {
    return { hopLe: true, endpoint: null };
  }
  const s = String(raw).trim();
  if (!s || s.length > 100) {
    return { hopLe: false, endpoint: null };
  }
  const ds = s.toLowerCase().split(',').map((x) => x.trim());
  if (!ds.length || ds.some((e) => !e || !TAP_ENDPOINT_H4_HOP_LE.includes(e))) {
    return { hopLe: false, endpoint: null };
  }
  return { hopLe: true, endpoint: [...new Set(ds)].join(',') };
}

function phanVi(mang, p) {
  if (!mang.length) return null;
  const s = [...mang].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

/** Đọc trạng thái cờ HS_BONG_PHEU_7_KENH phân biệt hoa/thường theo L6. */
function cheDoCoH4(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_BONG_PHEU_7_KENH')) return 'off';
  const v = env === process.env
    ? String(process.env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase()
    : String(env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase();
  return v === 'shadow' ? 'shadow' : 'off';
}

/** Đọc trạng thái cờ HS_BUOC_0_TRA_WEB phân biệt hoa/thường theo L6 (khớp tra-web-buoc-0.js). */
function cheDoCoTraWebB0(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_BUOC_0_TRA_WEB')) return 'off';
  const v = env === process.env
    ? String(process.env.HS_BUOC_0_TRA_WEB || 'off').trim().toLowerCase()
    : String(env.HS_BUOC_0_TRA_WEB || 'off').trim().toLowerCase();
  if (v === 'on' || v === '1' || v === 'true' || v === 'yes') return 'on';
  if (v === 'shadow' || v === 'bong') return 'shadow';
  return 'off';
}

function rutKenhDongB0(r) {
  const ds = [];
  if (Array.isArray(r.kenhDaDung)) {
    for (const k of r.kenhDaDung) {
      const s = String(k || '').trim().toLowerCase();
      if (s && !ds.includes(s)) ds.push(s);
    }
  }
  if (r.daGoiGlm === true && !ds.includes('glm')) ds.push('glm');
  return ds;
}

/**
 * Tổng hợp mảng dòng log bóng Bước 0 tra web (hỗ trợ cả bản ghi cũ chỉ có loiHoacQuaGio và bản ghi có failOpen/lyDoFailOpen).
 */
function tongHopBongTraWebB0DuPhong(dsDong = [], { tu = null, den = null, kenh = null, daCoDuLieu = true, env = process.env } = {}) {
  const tapKenh = kenh
    ? new Set(String(kenh).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
    : null;

  const loc = (dsDong || []).filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const ngay = String(r.thoiDiem || r.ts || '').slice(0, 10);
    if (tu && (!ngay || ngay < tu)) return false;
    if (den && (!ngay || ngay > den)) return false;
    if (tapKenh) {
      const ds = rutKenhDongB0(r);
      const nhomKenh = ds.length ? ds : ['khong_kenh'];
      if (!nhomKenh.some((k) => tapKenh.has(k))) return false;
    }
    return true;
  });

  const theoKenh = { searxng: 0, minimax: 0, oz_b0_tra: 0, glm: 0, khong_kenh: 0 };
  const theoLyDo = {};
  const dsMs = [];
  let msMax = null;
  let soCaFailOpen = 0;
  let coThuongHieu = 0;
  let coModel = 0;
  let truocDu2BanChat = 0;
  let sauDu2BanChat = 0;
  let tuDuNhoTraWeb = 0;
  let vanPhaiHoiKhach = 0;
  let soCaCoNguonXacMinh = 0;
  let tongNguonXacMinh = 0;
  let netSaiBiChan = 0;
  let tongTienLeBiChan = 0;

  for (const r of loc) {
    const ds = rutKenhDongB0(r);
    if (!ds.length) {
      theoKenh.khong_kenh += 1;
    } else {
      for (const k of ds) {
        theoKenh[k] = (theoKenh[k] || 0) + 1;
      }
    }

    const lyDo = typeof r.lyDoFailOpen === 'string' && r.lyDoFailOpen.trim()
      ? r.lyDoFailOpen.trim()
      : (typeof r.loiHoacQuaGio === 'string' && r.loiHoacQuaGio.trim() ? r.loiHoacQuaGio.trim() : null);
    const laFailOpen = r.failOpen === true || Boolean(lyDo);
    if (laFailOpen) {
      soCaFailOpen += 1;
      const khoaLyDo = lyDo || 'KHONG_RO';
      theoLyDo[khoaLyDo] = (theoLyDo[khoaLyDo] || 0) + 1;
    }

    if (r.coThuongHieu === true) coThuongHieu += 1;
    if (r.coModel === true) coModel += 1;
    if (r.truocDu2BanChat === true) truocDu2BanChat += 1;
    if (r.sauDu2BanChat === true) sauDu2BanChat += 1;
    if (r['tuDuNhờTraWeb'] === true || r.tuDuNhoTraWeb === true) tuDuNhoTraWeb += 1;
    if (r.vanPhaiHoiKhach === true) vanPhaiHoiKhach += 1;

    const soNguon = Number.isFinite(r.soNguonXacMinh) ? r.soNguonXacMinh : 0;
    if (soNguon > 0) {
      soCaCoNguonXacMinh += 1;
      tongNguonXacMinh += soNguon;
    }
    if (r.netSaiBiChan === true) netSaiBiChan += 1;
    if (Number.isFinite(r.soTienLeBiChan) && r.soTienLeBiChan > 0) {
      tongTienLeBiChan += r.soTienLeBiChan;
    }
    if (Number.isFinite(r.ms)) {
      dsMs.push(r.ms);
      if (msMax === null || r.ms > msMax) msMax = r.ms;
    }
  }

  return {
    daCoDuLieu,
    trangThaiCo: cheDoCoTraWebB0(env),
    boLoc: { tu: tu || null, den: den || null, kenh: kenh || null },
    soDong: loc.length,
    theoKenh,
    failOpen: {
      soCaFailOpen,
      tyLeFailOpen: loc.length > 0 ? Number((soCaFailOpen / loc.length).toFixed(4)) : null,
      theoLyDo,
    },
    banChat: {
      coThuongHieu,
      coModel,
      truocDu2BanChat,
      sauDu2BanChat,
      tuDuNhoTraWeb,
      vanPhaiHoiKhach,
    },
    anToan: {
      soCaCoNguonXacMinh,
      tongNguonXacMinh,
      netSaiBiChan,
      tongTienLeBiChan,
    },
    ms: {
      trungVi: phanVi(dsMs, 0.5),
      p95: phanVi(dsMs, 0.95),
      lonNhat: msMax,
    },
    tep: TEP_SHADOW_TRA_WEB,
  };
}

/**
 * Đọc báo cáo bóng Bước 0 tra web trên đĩa cục bộ: dùng bao-cao-bong-tra-web-b0.js nếu đã gộp,
 * ngược lại tự đọc bong-buoc-0-tra-web.jsonl độc lập.
 */
function docBaoCaoBongTraWebB0CucBo({ tu = null, den = null, kenh = null, env = process.env } = {}) {
  const tepModule = path.join(__dirname, 'bao-cao-bong-tra-web-b0.js');
  if (fs.existsSync(tepModule)) {
    const mod = require('./bao-cao-bong-tra-web-b0');
    if (typeof mod.baoCaoBongTraWebBuoc0 === 'function') {
      const kq = mod.baoCaoBongTraWebBuoc0({ tu, den, kenh });
      const trangThaiCo = typeof mod.cheDoCoTraWebBuoc0 === 'function'
        ? mod.cheDoCoTraWebBuoc0(env)
        : cheDoCoTraWebB0(env);
      return { ...kq, trangThaiCo };
    }
  }
  const tep = dataPath(TEP_SHADOW_TRA_WEB);
  if (!fs.existsSync(tep)) {
    return tongHopBongTraWebB0DuPhong([], { tu, den, kenh, daCoDuLieu: false, env });
  }
  const dong = [];
  try {
    const raw = fs.readFileSync(tep, 'utf8');
    for (const line of raw.split('\n')) {
      const s = line.trim();
      if (!s) continue;
      try { dong.push(JSON.parse(s)); } catch { /* bỏ dòng lỗi JSON */ }
    }
  } catch {
    return tongHopBongTraWebB0DuPhong([], { tu, den, kenh, daCoDuLieu: false, env });
  }
  return tongHopBongTraWebB0DuPhong(dong, { tu, den, kenh, daCoDuLieu: true, env });
}

/** Đánh giá luồng H3 (HS_BONG_TRI_THUC_E_A) theo tiêu chí bật/tắt của bang-co.json. */
function danhGiaLuongH3(bcH3, doMauH3 = null) {
  const bc = bcH3 && typeof bcH3 === 'object' ? bcH3 : {};
  const viPham = [];
  const soDong = Number.isFinite(bc.soDong) ? bc.soDong : 0;
  const soLuotChay = Number.isFinite(bc.soLuotChay) ? bc.soLuotChay : 0;
  const soLuotLoi = Number.isFinite(bc.soLuotLoi) ? bc.soLuotLoi : 0;
  const vuot8Kb = Number.isFinite(bc.cuaA?.vuot8Kb) ? bc.cuaA.vuot8Kb : 0;
  const llmLuot = Number.isFinite(bc.chiPhiLlm?.soLuot) ? bc.chiPhiLlm.soLuot : 0;
  const llmUsd = Number.isFinite(bc.chiPhiLlm?.usd) ? bc.chiPhiLlm.usd : 0;

  if (vuot8Kb > 0) viPham.push('VUOT_8192_BYTE');
  if (llmLuot > 0 || llmUsd > 0) viPham.push('PHAT_SINH_CHI_PHI_LLM');
  if (soDong >= 20 && (soLuotLoi / soDong) > NGUONG_TY_LE_LOI_TOI_DA) {
    viPham.push('TY_LE_LOI_VUOT_NGUONG');
  }
  if (doMauH3 && ((doMauH3.soKetLuanSai || 0) > 0 || (doMauH3.vuot8Kb || 0) > 0)) {
    viPham.push('DO_MAU_VI_PHAM');
  }

  const coLuotErpHoacCongOz = ((bc.theoBenGoi?.erp || 0) + (bc.theoBenGoi?.['cong-oz'] || 0)) > 0;
  const conThieuLuotChay = Math.max(0, NGUONG_LUOT_CHAY_TOI_THIEU - soLuotChay);

  let ketLuan = KET_LUAN_LUONG.DANG_THU_THAP;
  if (viPham.length > 0) {
    ketLuan = KET_LUAN_LUONG.VI_PHAM_TIEU_CHI_TAT;
  } else if (bc.trangThaiCo !== 'shadow' && soDong === 0) {
    ketLuan = KET_LUAN_LUONG.CHUA_BAT_CO;
  } else if (soLuotChay >= NGUONG_LUOT_CHAY_TOI_THIEU && coLuotErpHoacCongOz) {
    ketLuan = KET_LUAN_LUONG.SAN_SANG_XET_BAT;
  }

  return {
    co: 'HS_BONG_TRI_THUC_E_A',
    trangThaiCo: bc.trangThaiCo || 'off',
    ketLuan,
    soDong,
    soLuotChay,
    soLuotLoi,
    conThieuLuotChay,
    coLuotErpHoacCongOz,
    vuot8Kb,
    ketLuanTraiNhom4: Number.isFinite(bc.doiChieuDongCoCu?.ketLuanTraiNhom4) ? bc.doiChieuDongCoCu.ketLuanTraiNhom4 : 0,
    viPham,
  };
}

/** Đánh giá luồng H4 (HS_BONG_PHEU_7_KENH) theo tiêu chí bật/tắt của bang-co.json. */
function danhGiaLuongH4(bcH4, doMauH4 = null) {
  const bc = bcH4 && typeof bcH4 === 'object' ? bcH4 : {};
  const viPham = [];
  const soDong = Number.isFinite(bc.soDong) ? bc.soDong : 0;
  const soLuotChay = Number.isFinite(bc.soLuotChay) ? bc.soLuotChay : 0;
  const soLuotLoi = Number.isFinite(bc.soLuotLoi) ? bc.soLuotLoi : 0;
  const vuot8Kb = Number.isFinite(bc.vuot8Kb)
    ? bc.vuot8Kb
    : (Number.isFinite(bc.pheu?.vuot8Kb) ? bc.pheu.vuot8Kb : 0);
  const llmLuot = Number.isFinite(bc.chiPhiLlm?.soLuot) ? bc.chiPhiLlm.soLuot : 0;
  const llmUsd = Number.isFinite(bc.chiPhiLlm?.usd) ? bc.chiPhiLlm.usd : 0;

  if (vuot8Kb > 0) viPham.push('VUOT_8192_BYTE');
  if (llmLuot > 0 || llmUsd > 0) viPham.push('PHAT_SINH_CHI_PHI_LLM');
  if (soDong >= 20 && (soLuotLoi / soDong) > NGUONG_TY_LE_LOI_TOI_DA) {
    viPham.push('TY_LE_LOI_VUOT_NGUONG');
  }
  if (doMauH4 && (doMauH4.vuot8Kb || 0) > 0) {
    viPham.push('DO_MAU_VI_PHAM');
  }

  const conThieuLuotChay = Math.max(0, NGUONG_LUOT_CHAY_TOI_THIEU - soLuotChay);

  let ketLuan = KET_LUAN_LUONG.DANG_THU_THAP;
  if (viPham.length > 0) {
    ketLuan = KET_LUAN_LUONG.VI_PHAM_TIEU_CHI_TAT;
  } else if (bc.trangThaiCo !== 'shadow' && soDong === 0) {
    ketLuan = KET_LUAN_LUONG.CHUA_BAT_CO;
  } else if (soLuotChay >= NGUONG_LUOT_CHAY_TOI_THIEU) {
    ketLuan = KET_LUAN_LUONG.SAN_SANG_XET_BAT;
  }

  let theoEndpoint = null;
  if (bc.theoEndpoint && typeof bc.theoEndpoint === 'object') {
    theoEndpoint = {
      classify: Number.isFinite(bc.theoEndpoint.classify) ? bc.theoEndpoint.classify : 0,
      suggest: Number.isFinite(bc.theoEndpoint.suggest) ? bc.theoEndpoint.suggest : 0,
      suggest_batch: Number.isFinite(bc.theoEndpoint.suggest_batch) ? bc.theoEndpoint.suggest_batch : 0,
    };
    for (const [k, v] of Object.entries(bc.theoEndpoint)) {
      if (!(k in theoEndpoint) && Number.isFinite(v) && v > 0) {
        theoEndpoint[k] = v;
      }
    }
  }

  return {
    co: 'HS_BONG_PHEU_7_KENH',
    trangThaiCo: bc.trangThaiCo || 'off',
    ketLuan,
    soDong,
    soLuotChay,
    soLuotLoi,
    conThieuLuotChay,
    vuot8Kb,
    boLocEndpoint: bc.boLoc?.endpoint || null,
    theoEndpoint,
    soKetLuanBiPheuThuThach: Number.isFinite(bc.soKetLuanBiPheuThuThach) ? bc.soKetLuanBiPheuThuThach : 0,
    soChot8SoKiemVetDat: Number.isFinite(bc.soChot8SoKiemVetDat) ? bc.soChot8SoKiemVetDat : 0,
    viPham,
  };
}

/** Đánh giá luồng Bước 0 tra web (HS_BUOC_0_TRA_WEB) theo tiêu chí bật/tắt của bang-co.json. */
function danhGiaLuongTraWebB0(bcB0, doMauB0 = null) {
  const bc = bcB0 && typeof bcB0 === 'object' ? bcB0 : {};
  if (bc.chuaCoEndpoint === true) {
    return {
      co: 'HS_BUOC_0_TRA_WEB',
      trangThaiCo: bc.trangThaiCo || 'khong_ro',
      ketLuan: KET_LUAN_LUONG.CHUA_CO_ENDPOINT,
      soDong: 0,
      conThieuDong: NGUONG_LUOT_B0_TOI_THIEU,
      soCaTraKenh: 0,
      tyLeFailOpen: null,
      maHttp: bc.maHttp || null,
      viPham: [],
    };
  }

  const viPham = [];
  const soDong = Number.isFinite(bc.soDong) ? bc.soDong : 0;
  const soCaTraKenh = (bc.theoKenh?.searxng || 0) + (bc.theoKenh?.minimax || 0) + (bc.theoKenh?.oz_b0_tra || 0);
  const p95 = Number.isFinite(bc.ms?.p95) ? bc.ms.p95 : null;

  if (doMauB0 && (doMauB0.webTraNetSaiLotQua || 0) > 0) {
    viPham.push('DO_MAU_LOT_NET_SAI');
  }
  if (soDong >= NGUONG_LUOT_B0_TOI_THIEU && p95 !== null && p95 > NGUONG_P95_B0_MS) {
    viPham.push('DO_TRE_P95_VUOT_NGAN_SACH');
  }

  const conThieuDong = Math.max(0, NGUONG_LUOT_B0_TOI_THIEU - soDong);
  let ketLuan = KET_LUAN_LUONG.DANG_THU_THAP;
  if (viPham.length > 0) {
    ketLuan = KET_LUAN_LUONG.VI_PHAM_TIEU_CHI_TAT;
  } else if (bc.trangThaiCo !== 'shadow' && bc.trangThaiCo !== 'on' && soDong === 0) {
    ketLuan = KET_LUAN_LUONG.CHUA_BAT_CO;
  } else if (soDong >= NGUONG_LUOT_B0_TOI_THIEU && soCaTraKenh > 0) {
    ketLuan = KET_LUAN_LUONG.SAN_SANG_XET_BAT;
  }

  return {
    co: 'HS_BUOC_0_TRA_WEB',
    trangThaiCo: bc.trangThaiCo || 'off',
    ketLuan,
    soDong,
    conThieuDong,
    soCaTraKenh,
    soCaFailOpen: Number.isFinite(bc.failOpen?.soCaFailOpen) ? bc.failOpen.soCaFailOpen : 0,
    tyLeFailOpen: bc.failOpen?.tyLeFailOpen ?? null,
    tuDuNhoTraWeb: Number.isFinite(bc.banChat?.tuDuNhoTraWeb) ? bc.banChat.tuDuNhoTraWeb : 0,
    p95Ms: p95,
    viPham,
  };
}

/** Tổng hợp đánh giá 3 luồng P1a và checklist xác nhận máy chủ .120. */
function xetMocBongP1a({ h3 = null, h4 = null, b0 = null, doMau = null, ngayDanhGia = null } = {}) {
  const kqH3 = danhGiaLuongH3(h3, doMau?.h3 || null);
  const kqH4 = danhGiaLuongH4(h4, doMau?.h4 || null);
  const kqB0 = danhGiaLuongTraWebB0(b0, doMau?.buoc0TraWeb || null);
  const dsKq = [kqH3, kqH4, kqB0];

  let ketLuanChung = KET_LUAN_CHUNG.DANG_THU_THAP;
  if (dsKq.some((x) => x.ketLuan === KET_LUAN_LUONG.VI_PHAM_TIEU_CHI_TAT)) {
    ketLuanChung = KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT;
  } else if (dsKq.every((x) => x.ketLuan === KET_LUAN_LUONG.SAN_SANG_XET_BAT)) {
    ketLuanChung = KET_LUAN_CHUNG.SAN_SANG_XET_BAT;
  } else if (dsKq.some((x) => x.ketLuan === KET_LUAN_LUONG.CHUA_BAT_CO || x.ketLuan === KET_LUAN_LUONG.CHUA_CO_ENDPOINT)) {
    ketLuanChung = KET_LUAN_CHUNG.CHUA_BAT_DU_3_CO;
  }

  const checklist120 = {
    h3DangTangVa0ChiPhiLlm: kqH3.soLuotChay > 0 && !kqH3.viPham.includes('PHAT_SINH_CHI_PHI_LLM') && !kqH3.viPham.includes('VUOT_8192_BYTE'),
    h4DangTangVa0ChiPhiLlm: kqH4.soLuotChay > 0 && !kqH4.viPham.includes('PHAT_SINH_CHI_PHI_LLM') && !kqH4.viPham.includes('VUOT_8192_BYTE'),
    b0CoCaTraWebVaFailOpenAnToan: kqB0.ketLuan !== KET_LUAN_LUONG.CHUA_CO_ENDPOINT && kqB0.soCaTraKenh > 0 && kqB0.viPham.length === 0,
  };

  return {
    mocXet: MOC_XET_P1A,
    ngayDanhGia: ngayDanhGia || new Date().toISOString().slice(0, 10),
    ketLuanChung,
    checklist120,
    luong: {
      h3: kqH3,
      h4: kqH4,
      buoc0TraWeb: kqB0,
    },
    doMau: doMau || null,
    baoCaoGoc: {
      h3: h3 || null,
      h4: h4 || null,
      buoc0TraWeb: b0 || null,
    },
  };
}

/** Đọc đồng thời 3 tệp số đo chạy bóng trên đĩa cục bộ (HS_DATA_DIR) và đánh giá mốc P1a. */
function xetMocBongP1aCucBo({ tu = null, den = null, benGoi = null, endpointH4 = null, kenhB0 = null, env = process.env, doMau = null, ngayDanhGia = null } = {}) {
  const ep = chuanHoaEndpointH4(endpointH4);
  if (!ep.hopLe) {
    throw new Error('ENDPOINT_H4_KHONG_HOP_LE');
  }
  const h3 = {
    ...baoCaoBongEA({ tu, den, ...(benGoi ? { benGoi } : {}) }),
    trangThaiCo: cheDoBongTriThucEA(env),
  };
  const h4 = {
    ...baoCaoBongPheu7Kenh({
      tu,
      den,
      ...(benGoi ? { benGoi } : {}),
      ...(ep.endpoint ? { endpoint: ep.endpoint } : {}),
    }),
    trangThaiCo: cheDoCoH4(env),
  };
  const b0 = docBaoCaoBongTraWebB0CucBo({ tu, den, kenh: kenhB0, env });
  return xetMocBongP1a({ h3, h4, b0, doMau, ngayDanhGia });
}

function dungQuery(params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      sp.set(k, String(v).trim());
    }
  }
  const q = sp.toString();
  return q ? `?${q}` : '';
}

async function goiEndpointQuanTri({ url, token, timeoutMs, fetchImpl, choPhepChuaCo = false }) {
  const ac = new AbortController();
  const hen = setTimeout(() => ac.abort(), timeoutMs);
  if (hen.unref) hen.unref();
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: ac.signal,
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('KHONG_DU_QUYEN_QUAN_TRI');
    }
    if (choPhepChuaCo && (res.status === 404 || res.status === 400)) {
      if (res.status === 400) {
        let bodyErr = null;
        try {
          bodyErr = typeof res.json === 'function' ? await res.json() : null;
        } catch {
          bodyErr = null;
        }
        if (bodyErr && bodyErr.error === 'DAU_VAO_SAI') {
          throw new Error('LOI_HTTP_400');
        }
      }
      return {
        chuaCoEndpoint: true,
        maHttp: res.status,
        daCoDuLieu: false,
        trangThaiCo: 'khong_ro',
        soDong: 0,
      };
    }
    if (!res.ok) {
      throw new Error(`LOI_HTTP_${res.status}`);
    }
    return await res.json();
  } catch (err) {
    if (err && (err.message === 'KHONG_DU_QUYEN_QUAN_TRI' || /^LOI_HTTP_\d+$/.test(err.message))) {
      throw err;
    }
    if (err && err.name === 'AbortError') {
      throw new Error('QUA_GIO_GOI_MAY_CHU');
    }
    throw new Error('LOI_KET_NOI_MAY_CHU');
  } finally {
    clearTimeout(hen);
  }
}

/**
 * Lấy số đo trực tiếp từ 3 cửa quản trị /api/admin/* của máy chủ (.120 hoặc hs-kb.uythacnhapkhau.com)
 * và đánh giá mốc P1a. Không bao giờ ghi lại hay trả ra chuỗi Bearer token.
 */
async function layVaXetMocBongTuMayChu({
  baseUrl,
  token,
  tu = null,
  den = null,
  benGoi = null,
  endpointH4 = null,
  kenhB0 = null,
  timeoutMs = 8000,
  fetchImpl = globalThis.fetch,
  doMau = null,
  ngayDanhGia = null,
} = {}) {
  const goc = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/i.test(goc)) {
    throw new Error('URL_MAY_CHU_KHONG_HOP_LE');
  }
  const khoa = String(token || '').trim();
  if (!khoa) {
    throw new Error('THIEU_KHOA_QUAN_TRI');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('THIEU_FETCH_IMPL');
  }
  const ep = chuanHoaEndpointH4(endpointH4);
  if (!ep.hopLe) {
    throw new Error('ENDPOINT_H4_KHONG_HOP_LE');
  }
  const qH3 = dungQuery({ tu, den, benGoi });
  const qH4 = dungQuery({ tu, den, benGoi, endpoint: ep.endpoint });
  const qB0 = dungQuery({ tu, den, kenh: kenhB0 });

  const [h3, h4, b0] = await Promise.all([
    goiEndpointQuanTri({ url: `${goc}/api/admin/bong-tri-thuc-e-a${qH3}`, token: khoa, timeoutMs, fetchImpl }),
    goiEndpointQuanTri({ url: `${goc}/api/admin/bong-pheu-7-kenh${qH4}`, token: khoa, timeoutMs, fetchImpl }),
    goiEndpointQuanTri({ url: `${goc}/api/admin/bong-buoc-0-tra-web${qB0}`, token: khoa, timeoutMs, fetchImpl, choPhepChuaCo: true }),
  ]);

  return {
    nguon: goc,
    ...xetMocBongP1a({ h3, h4, b0, doMau, ngayDanhGia }),
  };
}

module.exports = {
  MOC_XET_P1A,
  TEP_SHADOW_TRA_WEB,
  NGUONG_LUOT_CHAY_TOI_THIEU,
  NGUONG_LUOT_B0_TOI_THIEU,
  NGUONG_TY_LE_LOI_TOI_DA,
  NGUONG_P95_B0_MS,
  TRAN_GOI_BYTE,
  NGAY_BAO_CAO,
  KET_LUAN_LUONG,
  KET_LUAN_CHUNG,
  TAP_ENDPOINT_H4_HOP_LE,
  chuanHoaEndpointH4,
  cheDoCoH4,
  cheDoCoTraWebB0,
  tongHopBongTraWebB0DuPhong,
  docBaoCaoBongTraWebB0CucBo,
  danhGiaLuongH3,
  danhGiaLuongH4,
  danhGiaLuongTraWebB0,
  xetMocBongP1a,
  xetMocBongP1aCucBo,
  layVaXetMocBongTuMayChu,
};
