'use strict';
/**
 * lib/tri-thuc/bao-cao-bong-s5-hoi-dap.js — Ghi và tổng hợp số đo chạy bóng S5 (HS_HOI_DAP_PHAN_VAI, #1830 P1b).
 *
 * Tách riêng khỏi noi-s5-hoi-dap.js và phan-vai-cau-hoi.js: CHỈ nạp node:fs, node:path và ../data-paths
 * để api/dataset.js không kéo lib/do-thi/ hay soTayNhom vào bao đóng require tĩnh (test-dau-noi & test-bang-canh).
 * Danh sách trắng tuyệt đối: 0 tên hàng khách, 0 chữ Hán, 0 khóa bí mật / token.
 */
const fs = require('node:fs');
const path = require('node:path');
const { dataPath } = require('../data-paths');

const TEP_SHADOW = 'bong-s5-hoi-dap.jsonl';
const NGAY_BAO_CAO = /^\d{4}-\d{2}-\d{2}$/;
const MOC_XET_S5 = '2026-12-22';
const MAU_TOI_THIEU_XET = 30;
const CHI_PHI_KHONG_LLM = Object.freeze({ soLuot: 0, tokenVao: 0, tokenRa: 0, usd: 0 });

const KHOA_VAI_TRO = Object.freeze(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const KHOA_HINH_THUC = Object.freeze(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO']);
const KHOA_BAC = Object.freeze(['null', '2', '4', '6', '8']);
const KHOA_KENH = Object.freeze(['classify', 'suggest', 'khac']);

/** Danh sách trắng khóa được phép lưu xuống bong-s5-hoi-dap.jsonl. */
const KHOA_DONG_S5 = Object.freeze([
  'ts',
  'kenh',
  'status',
  'soCauHoi',
  'chanBaoSai6So',
  'bacDaChungMinh',
  'maChot',
  'theoVaiTro',
  'theoHinhThuc',
  'coLoi',
  'chiPhiLlm',
]);

/** Kiểm chế độ cờ HS_HOI_DAP_PHAN_VAI có phân biệt hoa/thường trên Object.keys(env). */
function cheDoCoBongS5(env = process.env) {
  if (!env || !Object.keys(env).includes('HS_HOI_DAP_PHAN_VAI')) return 'off';
  const raw = env === process.env ? process.env.HS_HOI_DAP_PHAN_VAI : env.HS_HOI_DAP_PHAN_VAI;
  const v = String(raw || 'off').trim().toLowerCase();
  if (v === 'on' || v === 'shadow') return v;
  return 'off';
}

function chuanKenh(kenh) {
  return kenh === 'classify' || kenh === 'suggest' ? kenh : 'khac';
}

function chuanStatus(v) {
  const s = String(v || '').trim();
  return /^[A-Z0-9_]{1,40}$/.test(s) ? s : null;
}

function chuanBac(v) {
  return v === 2 || v === 4 || v === 6 || v === 8 ? v : null;
}

function lamSachPhanBo(obj, dsKhoa) {
  const kq = {};
  for (const k of dsKhoa) {
    const n = obj && Number.isFinite(obj[k]) && obj[k] > 0 ? Math.floor(obj[k]) : 0;
    kq[k] = n;
  }
  return kq;
}

function lamSachDongS5(duLieu = {}) {
  const tsRaw = typeof duLieu.ts === 'string' && !Number.isNaN(Date.parse(duLieu.ts))
    ? new Date(duLieu.ts).toISOString()
    : new Date().toISOString();
  const soCauHoi = Number.isFinite(duLieu.soCauHoi) && duLieu.soCauHoi > 0
    ? Math.floor(duLieu.soCauHoi)
    : 0;
  return {
    ts: tsRaw,
    kenh: chuanKenh(duLieu.kenh),
    status: chuanStatus(duLieu.status),
    soCauHoi,
    chanBaoSai6So: duLieu.chanBaoSai6So === true,
    bacDaChungMinh: chuanBac(duLieu.bacDaChungMinh),
    maChot: duLieu.maChot === true,
    theoVaiTro: lamSachPhanBo(duLieu.theoVaiTro, KHOA_VAI_TRO),
    theoHinhThuc: lamSachPhanBo(duLieu.theoHinhThuc, KHOA_HINH_THUC),
    coLoi: duLieu.coLoi === true,
    chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
  };
}

/** Ghi 1 dòng số đo S5 ẩn danh xuống tệp jsonl (fail-open hoàn toàn). */
function ghiDongBongS5(duLieu = {}, { tepShadow = null } = {}) {
  try {
    const sach = lamSachDongS5(duLieu);
    const dong = {};
    for (const k of KHOA_DONG_S5) dong[k] = sach[k];
    const tep = tepShadow || dataPath(TEP_SHADOW);
    fs.mkdirSync(path.dirname(tep), { recursive: true });
    fs.appendFileSync(tep, `${JSON.stringify(dong)}\n`, 'utf8');
    return true;
  } catch {
    return false;
  }
}

function docDongBongS5({ tepShadow = null } = {}) {
  const tep = tepShadow || dataPath(TEP_SHADOW);
  let dsDong = [];
  let daCoDuLieu = false;
  try {
    if (fs.existsSync(tep)) {
      const raw = fs.readFileSync(tep, 'utf8');
      for (const line of raw.split('\n')) {
        const s = line.trim();
        if (!s) continue;
        try {
          dsDong.push(JSON.parse(s));
        } catch {
          /* bỏ qua dòng hỏng */
        }
      }
      daCoDuLieu = dsDong.length > 0;
    }
  } catch {
    dsDong = [];
    daCoDuLieu = false;
  }
  return { dsDong, daCoDuLieu, tep };
}

function taoDemKhoa(dsKhoa) {
  const kq = {};
  for (const k of dsKhoa) kq[k] = 0;
  return kq;
}

/**
 * Tổng hợp mảng dòng số đo bong-s5-hoi-dap.jsonl (0 ký tự phần trăm, 0 dữ liệu riêng tư).
 */
function tongHopBongS5(dsDong = [], { tu = null, den = null, kenh = null, daCoDuLieu = true, env = process.env } = {}) {
  const tapKenh = kenh
    ? new Set(String(kenh).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
    : null;

  const loc = (dsDong || []).filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const ngay = typeof r.ts === 'string' ? r.ts.slice(0, 10) : '';
    if (tu && (!ngay || ngay < tu)) return false;
    if (den && (!ngay || ngay > den)) return false;
    if (tapKenh && !tapKenh.has(chuanKenh(r.kenh))) return false;
    return true;
  });

  const theoVaiTro = taoDemKhoa(KHOA_VAI_TRO);
  const theoHinhThuc = taoDemKhoa(KHOA_HINH_THUC);
  const theoBacDaChungMinh = taoDemKhoa(KHOA_BAC);
  const theoKenh = taoDemKhoa(KHOA_KENH);
  const theoStatus = {};

  let tongLuot = 0;
  let luotCoCauHoi = 0;
  let tongCauHoi = 0;
  let soLuotLoi = 0;
  let soCaChanBaoSai6So = 0;
  let soCaMaChot = 0;

  for (const r of loc) {
    const k = chuanKenh(r.kenh);
    theoKenh[k] = (theoKenh[k] || 0) + 1;

    if (r.coLoi === true) {
      soLuotLoi += 1;
      continue;
    }

    tongLuot += 1;
    const st = chuanStatus(r.status) || 'KHONG_RO';
    theoStatus[st] = (theoStatus[st] || 0) + 1;

    const bacKey = r.bacDaChungMinh === 2 || r.bacDaChungMinh === 4 || r.bacDaChungMinh === 6 || r.bacDaChungMinh === 8
      ? String(r.bacDaChungMinh)
      : 'null';
    theoBacDaChungMinh[bacKey] = (theoBacDaChungMinh[bacKey] || 0) + 1;

    if (r.maChot === true) soCaMaChot += 1;
    if (r.chanBaoSai6So === true) soCaChanBaoSai6So += 1;

    const nCau = Number.isFinite(r.soCauHoi) && r.soCauHoi > 0 ? Math.floor(r.soCauHoi) : 0;
    if (nCau > 0) {
      luotCoCauHoi += 1;
      tongCauHoi += nCau;
    }

    if (r.theoVaiTro && typeof r.theoVaiTro === 'object') {
      for (const vt of KHOA_VAI_TRO) {
        const dem = r.theoVaiTro[vt];
        if (Number.isFinite(dem) && dem > 0) theoVaiTro[vt] += Math.floor(dem);
      }
    }
    if (r.theoHinhThuc && typeof r.theoHinhThuc === 'object') {
      for (const ht of KHOA_HINH_THUC) {
        const dem = r.theoHinhThuc[ht];
        if (Number.isFinite(dem) && dem > 0) theoHinhThuc[ht] += Math.floor(dem);
      }
    }
  }

  const duMauToiThieu = tongLuot >= MAU_TOI_THIEU_XET;
  const khongCoLoi = soLuotLoi === 0;
  const sanSangXetBatOn = duMauToiThieu && khongCoLoi;
  let ghiChu = `Chưa đủ ${MAU_TOI_THIEU_XET} lượt bóng (${tongLuot}/${MAU_TOI_THIEU_XET}) trước mốc xét ${MOC_XET_S5}.`;
  if (!khongCoLoi) {
    ghiChu = `Phát hiện ${soLuotLoi} lượt lỗi chạy bóng cần kiểm tra trước khi xét bật on.`;
  } else if (sanSangXetBatOn) {
    ghiChu = `Đủ mẫu tối thiểu (${tongLuot}/${MAU_TOI_THIEU_XET}), 0 lỗi — sẵn sàng xét bật HS_HOI_DAP_PHAN_VAI=on.`;
  }

  return {
    daCoDuLieu,
    trangThaiCo: cheDoCoBongS5(env),
    mocXet: MOC_XET_S5,
    boLoc: { tu: tu || null, den: den || null, kenh: kenh || null },
    soDong: loc.length,
    tongLuot,
    luotCoCauHoi,
    tongCauHoi,
    soLuotLoi,
    soCaChanBaoSai6So,
    soCaMaChot,
    theoVaiTro,
    theoHinhThuc,
    theoBacDaChungMinh,
    theoKenh,
    theoStatus,
    chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
    danhGiaMocXet: {
      mauToiThieu: MAU_TOI_THIEU_XET,
      duMauToiThieu,
      khongCoLoi,
      sanSangXetBatOn,
      ghiChu,
    },
  };
}

/** Đọc tệp số đo hiện có trên đĩa và trả báo cáo tổng hợp cho GET /api/admin/bong-s5-hoi-dap. */
function baoCaoBongS5HoiDap({ tu = null, den = null, kenh = null, tepShadow = null, env = process.env } = {}) {
  const { dsDong, daCoDuLieu, tep } = docDongBongS5({ tepShadow });
  const bc = tongHopBongS5(dsDong, { tu, den, kenh, daCoDuLieu, env });
  return { ...bc, tep: path.basename(tep) };
}

module.exports = {
  TEP_SHADOW,
  NGAY_BAO_CAO,
  MOC_XET_S5,
  KHOA_DONG_S5,
  CHI_PHI_KHONG_LLM,
  cheDoCoBongS5,
  ghiDongBongS5,
  docDongBongS5,
  tongHopBongS5,
  baoCaoBongS5HoiDap,
};
