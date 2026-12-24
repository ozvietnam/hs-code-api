'use strict';
/**
 * lib/tri-thuc/xet-moc-bong-p1a.js — Bộ đánh giá hợp nhất mốc xét chạy bóng 2 luồng P1a (2026-12-14):
 *   1. H3: HS_BONG_TRI_THUC_E_A (bong-tri-thuc-e-a.jsonl / GET /api/admin/bong-tri-thuc-e-a)
 *   2. H4: HS_BONG_PHEU_7_KENH (bong-pheu-7-kenh.jsonl / GET /api/admin/bong-pheu-7-kenh)
 *
 * Luật L1 + L5 + L6 + L7:
 *   - Thuần đọc số đo ẩn danh và đánh giá tiêu chí bật/tắt của data/luat/bang-co.json; 0 đổi hành vi LLM,
 *     0 gọi LLM mới, 0 tạo cờ môi trường mới, 0 dùng ký tự phần trăm ASCII, 0 lộ khóa quản trị trong lỗi hay đầu ra.
 *   - Đọc số đo trên đĩa cục bộ, hoặc từ xa qua 2 cửa quản trị /api/admin/*.
 */
const { baoCaoBongEA, cheDoBongTriThucEA, NGAY_BAO_CAO } = require('./bong-e-a');
const { baoCaoBongPheu7Kenh } = require('./bao-cao-bong-pheu-h4');

const MOC_XET_P1A = '2026-12-14';
const NGUONG_LUOT_CHAY_TOI_THIEU = 67;
const NGUONG_TY_LE_LOI_TOI_DA = 0.05;
const TRAN_GOI_BYTE = 8 * 1024;

const KET_LUAN_LUONG = Object.freeze({
  SAN_SANG_XET_BAT: 'SAN_SANG_XET_BAT',
  DANG_THU_THAP: 'DANG_THU_THAP',
  CHUA_BAT_CO: 'CHUA_BAT_CO',
  VI_PHAM_TIEU_CHI_TAT: 'VI_PHAM_TIEU_CHI_TAT',
});

const KET_LUAN_CHUNG = Object.freeze({
  SAN_SANG_XET_BAT: 'SAN_SANG_XET_BAT',
  DANG_THU_THAP: 'DANG_THU_THAP',
  CHUA_BAT_DU_CO: 'CHUA_BAT_DU_CO',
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

/** Đọc trạng thái cờ HS_BONG_PHEU_7_KENH phân biệt hoa/thường theo L6. */
function cheDoCoH4(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_BONG_PHEU_7_KENH')) return 'off';
  const v = env === process.env
    ? String(process.env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase()
    : String(env.HS_BONG_PHEU_7_KENH || 'off').trim().toLowerCase();
  return v === 'shadow' ? 'shadow' : 'off';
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

/** Tổng hợp đánh giá 2 luồng P1a và checklist xác nhận máy chủ .120. */
function xetMocBongP1a({ h3 = null, h4 = null, doMau = null, ngayDanhGia = null } = {}) {
  const kqH3 = danhGiaLuongH3(h3, doMau?.h3 || null);
  const kqH4 = danhGiaLuongH4(h4, doMau?.h4 || null);
  const dsKq = [kqH3, kqH4];

  let ketLuanChung = KET_LUAN_CHUNG.DANG_THU_THAP;
  if (dsKq.some((x) => x.ketLuan === KET_LUAN_LUONG.VI_PHAM_TIEU_CHI_TAT)) {
    ketLuanChung = KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT;
  } else if (dsKq.every((x) => x.ketLuan === KET_LUAN_LUONG.SAN_SANG_XET_BAT)) {
    ketLuanChung = KET_LUAN_CHUNG.SAN_SANG_XET_BAT;
  } else if (dsKq.some((x) => x.ketLuan === KET_LUAN_LUONG.CHUA_BAT_CO)) {
    ketLuanChung = KET_LUAN_CHUNG.CHUA_BAT_DU_CO;
  }

  const checklist120 = {
    h3DangTangVa0ChiPhiLlm: kqH3.soLuotChay > 0 && !kqH3.viPham.includes('PHAT_SINH_CHI_PHI_LLM') && !kqH3.viPham.includes('VUOT_8192_BYTE'),
    h4DangTangVa0ChiPhiLlm: kqH4.soLuotChay > 0 && !kqH4.viPham.includes('PHAT_SINH_CHI_PHI_LLM') && !kqH4.viPham.includes('VUOT_8192_BYTE'),
  };

  return {
    mocXet: MOC_XET_P1A,
    ngayDanhGia: ngayDanhGia || new Date().toISOString().slice(0, 10),
    ketLuanChung,
    checklist120,
    luong: {
      h3: kqH3,
      h4: kqH4,
    },
    doMau: doMau || null,
    baoCaoGoc: {
      h3: h3 || null,
      h4: h4 || null,
    },
  };
}

/** Đọc đồng thời 2 tệp số đo chạy bóng trên đĩa cục bộ (HS_DATA_DIR) và đánh giá mốc P1a. */
function xetMocBongP1aCucBo({ tu = null, den = null, benGoi = null, endpointH4 = null, env = process.env, doMau = null, ngayDanhGia = null } = {}) {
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
  return xetMocBongP1a({ h3, h4, doMau, ngayDanhGia });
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

async function goiEndpointQuanTri({ url, token, timeoutMs, fetchImpl }) {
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
 * Lấy số đo trực tiếp từ 2 cửa quản trị /api/admin/* của máy chủ (.120 hoặc hs-kb.uythacnhapkhau.com)
 * và đánh giá mốc P1a. Không bao giờ ghi lại hay trả ra chuỗi Bearer token.
 */
async function layVaXetMocBongTuMayChu({
  baseUrl,
  token,
  tu = null,
  den = null,
  benGoi = null,
  endpointH4 = null,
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

  const [h3, h4] = await Promise.all([
    goiEndpointQuanTri({ url: `${goc}/api/admin/bong-tri-thuc-e-a${qH3}`, token: khoa, timeoutMs, fetchImpl }),
    goiEndpointQuanTri({ url: `${goc}/api/admin/bong-pheu-7-kenh${qH4}`, token: khoa, timeoutMs, fetchImpl }),
  ]);

  return {
    nguon: goc,
    ...xetMocBongP1a({ h3, h4, doMau, ngayDanhGia }),
  };
}

module.exports = {
  MOC_XET_P1A,
  NGUONG_LUOT_CHAY_TOI_THIEU,
  NGUONG_TY_LE_LOI_TOI_DA,
  TRAN_GOI_BYTE,
  NGAY_BAO_CAO,
  KET_LUAN_LUONG,
  KET_LUAN_CHUNG,
  TAP_ENDPOINT_H4_HOP_LE,
  chuanHoaEndpointH4,
  cheDoCoH4,
  danhGiaLuongH3,
  danhGiaLuongH4,
  xetMocBongP1a,
  xetMocBongP1aCucBo,
  layVaXetMocBongTuMayChu,
};
