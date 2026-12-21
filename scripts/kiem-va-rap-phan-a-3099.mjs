#!/usr/bin/env node
// scripts/kiem-va-rap-phan-a-3099.mjs — Cổng máy kiểm lô JSONL Phần A (oz-notebooklm), đo phân bố thứ hạng lapCacTruongHop,
// và ráp ví dụ dạy G10 chống rò bộ thử 1.815 ca (#3099). Chỉ đọc repo, chỉ ghi ngoài repo khi truyền --xuat-day.
// Tuyệt đối không dùng ký tự phần trăm ASCII (0x25).
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { khongDau, xayChiMucBoThu3099, kiemBanGhiLotBoThu } from './kiem-lot-bo-thu-3099.mjs';
import {
  G10,
  kiemTraDuongDanRaAnToan,
  sha256Hex,
  docPhienBanDuLieu,
  laNhomConLai,
  chonPhanTheoBam,
} from './sinh-du-lieu-day-nhan-dang-nhom.mjs';

const require = createRequire(import.meta.url);
const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

export const LY_DO_TRUOT = Object.freeze({
  THIEU_HOAC_SAI_KHUON: 'THIEU_HOAC_SAI_KHUON',
  CO_KY_TU_PHAN_TRAM: 'CO_KY_TU_PHAN_TRAM',
  CO_MA_HS_HOAC_SO_NHOM: 'CO_MA_HS_HOAC_SO_NHOM',
  CO_TEN_DOANH_NGHIEP_HOA_DON: 'CO_TEN_DOANH_NGHIEP_HOA_DON',
  TRUNG_TRONG_LO: 'TRUNG_TRONG_LO',
  TRUNG_BO_THU_1815: 'TRUNG_BO_THU_1815',
  GIONG_CHU_NHOM_BIEU_THUE: 'GIONG_CHU_NHOM_BIEU_THUE',
});

export const DOI_CHUNG_BO_THU_THAT = Object.freeze({
  tong: 1815,
  dungDau: 895,
  hang2Den5: 343,
  hang6Den40: 295,
  vangMat: 282,
});

const NGON_NGU_HOP_LE = new Set(['vi', 'en', 'zh']);
const MUC_CHI_TIET_HOP_LE = new Set(['TEN', 'TEN_CHAT_LIEU_CONG_DUNG', 'TIN_RAO']);
const LOAI_HOP_LE = new Set(['DIEN_HINH', 'DE_NHAM']);
const RE_TOA_DO_NGUON = /^[a-z][a-z0-9_-]*:[^\s]+$/i;
const RE_MA_HS_CO_CHAM = /\b\d{2,4}\.\d{2}(?:\.\d{2})?\b/;
const RE_CHUOI_6_8_SO = /\b\d{6,8}\b/;
const RE_TU_KHOA_HS_KEM_SO = /\b(?:ma\s*hs|hs\s*code|nhom|chuong|phan\s*nhom|heading|chapter|subheading)\s*[:#.-]?\s*\d{2,8}\b/i;
const RE_DOANH_NGHIEP_HOA_DON = /\b(?:cong\s*ty|tnhh|co\s*,?\s*ltd|jsc|corp|inc|mst|ma\s*so\s*thue|so\s*hoa\s*don|invoice\s*no)\b/i;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);

const lamTron4 = (x) => Math.round(x * 10000) / 10000;

function tachTapToken(s) {
  const k = khongDau(s);
  if (!k) return new Set();
  return new Set(k.split(' ').filter(Boolean));
}

function chiSoTap(a, b) {
  if (!a.size || !b.size) return { jaccard: 0, phuB: 0, phuA: 0 };
  let giao = 0;
  for (const t of a) {
    if (b.has(t)) giao += 1;
  }
  const hop = a.size + b.size - giao;
  return {
    jaccard: hop > 0 ? giao / hop : 0,
    phuB: giao / b.size,
    phuA: giao / a.size,
  };
}

/** Đo độ giống token giữa `loi` và `chu('bieu:' + nhom4)` (kèm vế tách bởi dấu chấm phẩy và tên tiếng Anh nếu có). */
export function doGiongChuBieu(loi, chuBieu, { enBieu = '' } = {}) {
  const tapLoi = tachTapToken(loi);
  const tapBieu = tachTapToken(chuBieu);
  if (!tapLoi.size || !tapBieu.size) {
    return { diem: 0, jaccard: 0, phuBieu: 0, phuLoi: 0, jaccardVe: 0 };
  }

  const csChinh = chiSoTap(tapLoi, tapBieu);
  let jaccardVe = 0;
  const cacVe = String(chuBieu || '').split(';');
  for (const ve of cacVe) {
    const tapVe = tachTapToken(ve);
    if (tapVe.size < 4) continue;
    const csVe = chiSoTap(tapLoi, tapVe);
    if (csVe.jaccard > jaccardVe) jaccardVe = csVe.jaccard;
  }

  let diemEn = 0;
  if (enBieu) {
    const tapEn = tachTapToken(enBieu);
    if (tapEn.size >= 2) {
      const csEn = chiSoTap(tapLoi, tapEn);
      diemEn = Math.max(csEn.jaccard, csEn.phuB);
    }
  }

  const diem = Math.max(csChinh.jaccard, csChinh.phuB, jaccardVe, diemEn);
  return {
    diem: lamTron4(diem),
    jaccard: lamTron4(csChinh.jaccard),
    phuBieu: lamTron4(csChinh.phuB),
    phuLoi: lamTron4(csChinh.phuA),
    jaccardVe: lamTron4(jaccardVe),
  };
}

function kiemKhuonDong(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return 'dòng không phải đối tượng JSON';
  }
  if (typeof row.id !== 'string' || !row.id.trim()) return 'thiếu id';
  if (typeof row.nhom4 !== 'string' || !/^\d{4}$/.test(row.nhom4) || !G10.chuNhom(row.nhom4)) {
    return `nhom4 không hợp lệ hoặc không có trong biểu thuế (${String(row.nhom4 ?? '')})`;
  }
  if (typeof row.loi !== 'string' || !row.loi.trim()) return 'thiếu loi';
  if (!NGON_NGU_HOP_LE.has(row.ngonNgu)) return `ngonNgu không hợp lệ (${String(row.ngonNgu ?? '')})`;
  if (!MUC_CHI_TIET_HOP_LE.has(row.mucChiTiet)) return `mucChiTiet không hợp lệ (${String(row.mucChiTiet ?? '')})`;
  if (!LOAI_HOP_LE.has(row.loai)) return `loai không hợp lệ (${String(row.loai ?? '')})`;
  if (!Array.isArray(row.nguon) || row.nguon.length === 0) return 'nguon phải là mảng khác rỗng';
  for (const ng of row.nguon) {
    if (typeof ng !== 'string' || !RE_TOA_DO_NGUON.test(ng.trim())) {
      return `toạ độ nguon không hợp lệ (${String(ng ?? '')})`;
    }
  }
  if (row.loai === 'DE_NHAM') {
    if (typeof row.trich !== 'string' || !row.trich.trim()) {
      return 'DE_NHAM bắt buộc có trich khác rỗng';
    }
  } else if (row.trich != null && typeof row.trich !== 'string') {
    return 'trich không phải chuỗi';
  }
  return null;
}

function chuaMaHsHoacSoNhom(row) {
  const loi = String(row.loi || '');
  const nhomCam = new Set([row.nhom4]);
  for (const ng of row.nguon) {
    const matches = String(ng).match(/\d{4}/g) || [];
    for (const m4 of matches) {
      if (G10.chuNhom(m4)) nhomCam.add(m4);
    }
  }
  for (const h4 of nhomCam) {
    if (new RegExp(`(?:^|\\D)${h4}(?:\\D|$)`).test(loi)) {
      return `chứa số nhóm ${h4}`;
    }
  }
  if (RE_MA_HS_CO_CHAM.test(loi)) return 'chứa mã HS có dấu chấm';
  if (RE_CHUOI_6_8_SO.test(loi)) return 'chứa chuỗi 6..8 chữ số';
  const loiKhongDau = khongDau(loi);
  if (RE_TU_KHOA_HS_KEM_SO.test(loiKhongDau)) return 'chứa từ khoá HS/nhóm/chương kèm số';
  return null;
}

function tinhPhanVi(sortedNums, p) {
  if (!sortedNums.length) return 0;
  const idx = Math.min(sortedNums.length - 1, Math.max(0, Math.ceil(sortedNums.length * p) - 1));
  return sortedNums[idx];
}

function thongKeDiemGiong(dsDiem, nguongDangDung) {
  if (!dsDiem.length) {
    return {
      soMau: 0,
      min: 0,
      p50: 0,
      p90: 0,
      p95: 0,
      max: 0,
      nguongDangDung,
      nguongDeNghi: nguongDangDung,
    };
  }
  const sorted = [...dsDiem].sort((a, b) => a - b);
  const p50 = sorted[Math.floor((sorted.length - 1) / 2)];
  const p90 = tinhPhanVi(sorted, 0.90);
  const p95 = tinhPhanVi(sorted, 0.95);
  const max = sorted[sorted.length - 1];
  const deNghiRaw = Math.min(0.75, Math.max(0.50, Math.round((p90 + 0.15) * 100) / 100));
  return {
    soMau: sorted.length,
    min: sorted[0],
    p50,
    p90,
    p95,
    max,
    nguongDangDung,
    nguongDeNghi: deNghiRaw,
  };
}

function docDongTuDauVao(vao) {
  if (Array.isArray(vao)) {
    return vao.map((item, idx) => ({ dongSo: idx + 1, raw: item, parsed: item, parseError: false }));
  }
  const abs = path.resolve(String(vao || ''));
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    const err = new Error(`Không tìm thấy tệp JSONL đầu vào: ${abs}`);
    err.exitCode = 2;
    throw err;
  }
  const lines = fs.readFileSync(abs, 'utf8').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const s = lines[i].trim();
    if (!s) continue;
    try {
      out.push({ dongSo: i + 1, raw: s, parsed: JSON.parse(s), parseError: false });
    } catch {
      out.push({ dongSo: i + 1, raw: s, parsed: null, parseError: true });
    }
  }
  return out;
}

/**
 * Cổng kiểm máy cho tệp JSONL Phần A (oz-notebooklm).
 * @param {string|object[]} vao Đường dẫn tệp .jsonl hoặc mảng đối tượng.
 * @param {{ nguongGiong?: number, chiMucBoThu?: object }} [opts]
 */
export function kiemLoPhanA3099(vao, { nguongGiong = 0.70, chiMucBoThu = xayChiMucBoThu3099() } = {}) {
  const nguong = Number(nguongGiong);
  const nguongHopLe = Number.isFinite(nguong) && nguong > 0 && nguong <= 1 ? nguong : 0.70;
  const cacDong = docDongTuDauVao(vao);

  const demLyDo = {};
  for (const lyDo of Object.values(LY_DO_TRUOT)) demLyDo[lyDo] = 0;

  const daThayLoi = new Set();
  const dongDat = [];
  const dongTruot = [];
  const dsDiemGiongTatCa = [];
  const dsDiemGiongDat = [];

  for (const muc of cacDong) {
    const row = muc.parsed;
    const ghiTruot = (lyDo, chiTiet) => {
      demLyDo[lyDo] = (demLyDo[lyDo] || 0) + 1;
      dongTruot.push({
        dongSo: muc.dongSo,
        id: row && typeof row === 'object' ? (row.id ?? null) : null,
        nhom4: row && typeof row === 'object' ? (row.nhom4 ?? null) : null,
        lyDo,
        chiTiet,
      });
    };

    if (muc.parseError) {
      ghiTruot(LY_DO_TRUOT.THIEU_HOAC_SAI_KHUON, 'JSON không hợp lệ');
      continue;
    }
    const loiKhuon = kiemKhuonDong(row);
    if (loiKhuon) {
      ghiTruot(LY_DO_TRUOT.THIEU_HOAC_SAI_KHUON, loiKhuon);
      continue;
    }

    const loi = row.loi.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (loi.includes(KY_TU_PHAN_TRAM)) {
      ghiTruot(LY_DO_TRUOT.CO_KY_TU_PHAN_TRAM, 'loi chứa ký tự phần trăm ASCII');
      continue;
    }

    const loiMa = chuaMaHsHoacSoNhom(row);
    if (loiMa) {
      ghiTruot(LY_DO_TRUOT.CO_MA_HS_HOAC_SO_NHOM, loiMa);
      continue;
    }

    const loiKhongDau = khongDau(loi);
    if (RE_DOANH_NGHIEP_HOA_DON.test(loiKhongDau)) {
      ghiTruot(LY_DO_TRUOT.CO_TEN_DOANH_NGHIEP_HOA_DON, 'loi chứa dấu hiệu doanh nghiệp, MST hoặc hoá đơn');
      continue;
    }

    if (!loiKhongDau || daThayLoi.has(loiKhongDau)) {
      ghiTruot(LY_DO_TRUOT.TRUNG_TRONG_LO, 'trùng mô tả chuẩn hoá trong cùng lô');
      continue;
    }
    daThayLoi.add(loiKhongDau);

    const kqLot = kiemBanGhiLotBoThu({ id: row.id, nguonId: row.id, moTa: loi }, chiMucBoThu);
    if (kqLot) {
      ghiTruot(LY_DO_TRUOT.TRUNG_BO_THU_1815, kqLot.lyDo);
      continue;
    }

    const chuBieu = G10.chuNhom(row.nhom4);
    let enBieu = '';
    if (row.ngonNgu === 'en') {
      try { enBieu = String(chu(`en:${row.nhom4}`) || '').trim(); } catch { enBieu = ''; }
    }
    const giong = doGiongChuBieu(loi, chuBieu, { enBieu });
    dsDiemGiongTatCa.push(giong.diem);
    if (giong.diem >= nguongHopLe) {
      ghiTruot(
        LY_DO_TRUOT.GIONG_CHU_NHOM_BIEU_THUE,
        `diem=${giong.diem} >= nguong=${nguongHopLe} (jaccard=${giong.jaccard}, phuBieu=${giong.phuBieu})`,
      );
      continue;
    }

    dsDiemGiongDat.push(giong.diem);
    dongDat.push({
      ...row,
      loi,
      _giong: giong,
    });
  }

  return {
    tongDong: cacDong.length,
    soDat: dongDat.length,
    soTruot: dongTruot.length,
    demLyDo,
    thongKeDoGiong: {
      tatCaQuaKiemChu: thongKeDiemGiong(dsDiemGiongTatCa, nguongHopLe),
      chiDongDat: thongKeDiemGiong(dsDiemGiongDat, nguongHopLe),
    },
    dongDat,
    dongTruot,
  };
}

/** Số đo khách quan thứ hạng của `nhom4` trong `thuTuDoc` do `lapCacTruongHop(loi)` trả (không dùng để lọc). */
export async function doPhanBoThuHang(rowsDatCong) {
  const phanBo = { dungDau: 0, hang2Den5: 0, hang6Den40: 0, vangMat: 0 };
  const thuTuDocTheoId = new Map();

  for (const row of rowsDatCong) {
    const kq = await lapCacTruongHop(row.loi);
    const thuTuDoc = Array.isArray(kq?.thuTuDoc) ? kq.thuTuDoc : [];
    thuTuDocTheoId.set(row.id, thuTuDoc);

    const idx = thuTuDoc.indexOf(row.nhom4);
    if (idx === 0) phanBo.dungDau += 1;
    else if (idx >= 1 && idx <= 4) phanBo.hang2Den5 += 1;
    else if (idx >= 5 && idx <= 39) phanBo.hang6Den40 += 1;
    else phanBo.vangMat += 1;
  }

  return {
    tong: rowsDatCong.length,
    phanBo,
    doiChungBoThuThat: DOI_CHUNG_BO_THU_THAT,
    thuTuDocTheoId,
  };
}

/** Ráp ví dụ dạy G10 từ các dòng đã qua cổng Phần A, kiểm chống lọt 1.815 ca và xuất ra ngoài repo nếu truyền `--xuat-day`. */
export function rapViDuDayTuPhanA({
  rowsDatCong,
  thuTuDocTheoId,
  chiMucBoThu = xayChiMucBoThu3099(),
  xuatDay = null,
  phanBoThuHang = null,
  thongKeDoGiong = null,
} = {}) {
  const phienBanDuLieu = docPhienBanDuLieu();
  const cacBanGhi = [];
  let boQuaThuTuDoc = 0;
  let boQuaCauHoi = 0;

  for (const row of rowsDatCong) {
    const thuTuDoc = thuTuDocTheoId.get(row.id) || [];
    if (thuTuDoc.length < 2) {
      boQuaThuTuDoc += 1;
      continue;
    }

    const cuaSo = thuTuDoc.slice(0, 5);
    const conLai = thuTuDoc.slice(5);
    const goi = G10.dauDocNhanDangNhom({ cuaSo, conLai });
    const q = goi?.cau?.[0];
    if (!q) {
      boQuaCauHoi += 1;
      continue;
    }

    const dapAn = cuaSo.includes(row.nhom4) ? G10.giaTriNhom(row.nhom4) : G10.KHONG_MO_TA_NAO;
    const canonicalKey = `phan_a|${row.id}|${khongDau(row.loi)}`;
    const banGhi = {
      id: `phan_a:${sha256Hex(canonicalKey).slice(0, 16)}`,
      nguon: 'phan_a',
      nguonId: row.id,
      phienBanDuLieu,
      moTa: row.loi,
      nhomDung: row.nhom4,
      ngonNgu: row.ngonNgu,
      mucChiTiet: row.mucChiTiet,
      loai: row.loai,
      cuaSo,
      noiDung: q.noiDung,
      luaChon: q.luaChon,
      dapAn,
      laNhomConLai: laNhomConLai(row.nhom4),
      phan: chonPhanTheoBam(canonicalKey),
    };

    const lot = kiemBanGhiLotBoThu(banGhi, chiMucBoThu);
    if (lot) {
      const err = new Error(`Phát hiện rò lọt bộ thử 1.815 ca sau khi ráp ở ${banGhi.nguonId}: ${lot.lyDo}`);
      err.exitCode = 1;
      throw err;
    }
    cacBanGhi.push(banGhi);
  }

  cacBanGhi.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const theoPhan = { train: [], val: [], holdout: [] };
  const theoNhom = {};
  const theoNgonNgu = {};
  const theoLoai = {};
  const theoDapAn = { NHOM: 0, KHONG_MO_TA_NAO: 0 };
  const demConLai = { true: 0, false: 0 };

  for (const r of cacBanGhi) {
    theoPhan[r.phan].push(r);
    theoNhom[r.nhomDung] = (theoNhom[r.nhomDung] || 0) + 1;
    theoNgonNgu[r.ngonNgu] = (theoNgonNgu[r.ngonNgu] || 0) + 1;
    theoLoai[r.loai] = (theoLoai[r.loai] || 0) + 1;
    if (r.dapAn === G10.KHONG_MO_TA_NAO) theoDapAn.KHONG_MO_TA_NAO += 1;
    else theoDapAn.NHOM += 1;
    demConLai[r.laNhomConLai ? 'true' : 'false'] += 1;
  }

  let outDir = null;
  let sha256 = null;

  if (xuatDay != null) {
    const ktra = kiemTraDuongDanRaAnToan(xuatDay);
    if (!ktra.ok) {
      const err = new Error(ktra.lyDo);
      err.exitCode = 2;
      throw err;
    }
    outDir = ktra.absOut;
    fs.mkdirSync(outDir, { recursive: true });
    const ghiJsonl = (ten, ds) => {
      const body = ds.length ? `${ds.map((x) => JSON.stringify(x)).join('\n')}\n` : '';
      fs.writeFileSync(path.join(outDir, ten), body, 'utf8');
      return sha256Hex(body);
    };
    sha256 = {
      all: ghiJsonl('all.jsonl', cacBanGhi),
      train: ghiJsonl('train.jsonl', theoPhan.train),
      val: ghiJsonl('val.jsonl', theoPhan.val),
      holdout: ghiJsonl('holdout.jsonl', theoPhan.holdout),
    };
  }

  const manifest = {
    phienBanKichBan: 'kiem-va-rap-phan-a-3099@1',
    phienBanDuLieu,
    boQuaThuTuDoc,
    boQuaCauHoi,
    tongViDu: cacBanGhi.length,
    soNhomKhacNhau: Object.keys(theoNhom).length,
    theoPhan: {
      train: theoPhan.train.length,
      val: theoPhan.val.length,
      holdout: theoPhan.holdout.length,
    },
    theoNhom,
    theoNgonNgu,
    theoLoai,
    theoDapAn,
    laNhomConLai: demConLai,
    ...(phanBoThuHang ? { phanBoThuHang } : {}),
    ...(thongKeDoGiong ? { thongKeDoGiong } : {}),
    ...(sha256 ? { sha256 } : {}),
  };

  if (outDir) {
    fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }

  return { outDir, cacBanGhi, manifest };
}

/** Chuẩn hoá văn bản `loi` để đối chiếu nhất quán giữa đầu vào Phần A và bản chấm chéo. */
export function chuanHoaLoiChamCheo(s) {
  return String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

const DO_CHAT_KET_LUAN_DOC = Object.freeze({
  SAI: 4,
  MO_HO: 3,
  KHAC: 2,
  DAT: 1,
});

function xepHangKetLuanDoc(obj) {
  const kl = String(obj?.ketLuan || '').trim().toUpperCase();
  if (kl === 'SAI') return DO_CHAT_KET_LUAN_DOC.SAI;
  if (kl === 'MO_HO') return DO_CHAT_KET_LUAN_DOC.MO_HO;
  if (kl === 'DAT') return DO_CHAT_KET_LUAN_DOC.DAT;
  return DO_CHAT_KET_LUAN_DOC.KHAC;
}

/** Đọc tệp JSONL kết quả chấm chéo khác họ (bỏ qua dòng cuối bị cắt dở; trùng id giữ mức chặt hơn). */
export function docBanDoChamCheo(chamCheoPath) {
  const abs = path.resolve(String(chamCheoPath || ''));
  if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    const err = new Error(`Không tìm thấy tệp chấm chéo JSONL: ${abs}`);
    err.exitCode = 2;
    throw err;
  }
  const map = new Map();
  let soDongCatDo = 0;
  let soDongTrungId = 0;
  for (const raw of fs.readFileSync(abs, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj.id === 'string' && obj.id.trim()) {
        const id = obj.id.trim();
        const prev = map.get(id);
        if (!prev) {
          map.set(id, obj);
        } else {
          soDongTrungId += 1;
          const loiPrev = chuanHoaLoiChamCheo(prev.loi);
          const loiMoi = chuanHoaLoiChamCheo(obj.loi);
          if (loiPrev && loiMoi && loiPrev !== loiMoi) {
            // Trùng id nhưng lệch nội dung `loi` trong cùng tệp chấm → đánh dấu mâu thuẫn để không lọt DAT.
            map.set(id, { ...obj, ketLuan: 'MAU_THUAN_TRUNG_ID', loi: '' });
          } else if (xepHangKetLuanDoc(obj) > xepHangKetLuanDoc(prev)) {
            map.set(id, loiMoi ? obj : { ...obj, loi: prev.loi });
          } else if (!loiPrev && loiMoi && String(prev.ketLuan || '').trim().toUpperCase() !== 'DAT') {
            map.set(id, { ...prev, loi: obj.loi });
          }
        }
      }
    } catch {
      soDongCatDo += 1;
    }
  }
  return { abs, map, soDongCatDo, soDongTrungId };
}

/** Chỉ giữ các dòng có ketLuan === 'DAT' và khớp `loi` đã chuẩn hoá từ giám khảo khác họ trước khi ráp R3 (#3099). */
export function locTheoChamCheo(rowsDatCong, mapChamCheo) {
  const dongGiu = [];
  const thongKe = {
    tongTruocLoc: rowsDatCong.length,
    soDat: 0,
    soSai: 0,
    soMoHo: 0,
    chuaCham: 0,
    lechLoi: 0,
    ketLuanLa: 0,
    theoLoai: {
      DIEN_HINH: { dat: 0, sai: 0, moHo: 0, chuaCham: 0 },
      DE_NHAM: { dat: 0, sai: 0, moHo: 0, chuaCham: 0 },
    },
    mauBiLoai: [],
  };
  for (const row of rowsDatCong) {
    const kLoai = row.loai === 'DE_NHAM' ? 'DE_NHAM' : 'DIEN_HINH';
    const oLoai = thongKe.theoLoai[kLoai];
    const idKey = typeof row.id === 'string' ? row.id.trim() : '';
    const cc = idKey ? mapChamCheo.get(idKey) : null;
    if (!cc) {
      thongKe.chuaCham += 1;
      oLoai.chuaCham += 1;
      continue;
    }
    const loiHienTai = chuanHoaLoiChamCheo(row.loi);
    const loiDaCham = typeof cc.loi === 'string' ? chuanHoaLoiChamCheo(cc.loi) : '';
    const nhomLoi = Boolean(cc.nhom4) && String(cc.nhom4).trim() !== String(row.nhom4 || '').trim();
    if (!loiDaCham || loiDaCham !== loiHienTai || nhomLoi) {
      thongKe.chuaCham += 1;
      thongKe.lechLoi += 1;
      oLoai.chuaCham += 1;
      if (thongKe.mauBiLoai.length < 20) {
        thongKe.mauBiLoai.push({
          id: row.id,
          nhom4: row.nhom4,
          loai: row.loai,
          ketLuan: nhomLoi ? 'LECH_NHOM' : 'LECH_LOI',
          nhomDeNghi: cc.nhomDeNghi || '',
          lyDo: nhomLoi
            ? `nhom4 đã chấm (${cc.nhom4}) khác hiện tại (${row.nhom4})`
            : 'nội dung loi đã thay đổi hoặc thiếu loi trong tệp chấm chéo',
        });
      }
      continue;
    }
    const kl = String(cc.ketLuan || '').trim().toUpperCase();
    if (kl === 'DAT') {
      thongKe.soDat += 1;
      oLoai.dat += 1;
      dongGiu.push(row);
    } else {
      if (kl === 'SAI') {
        thongKe.soSai += 1;
        oLoai.sai += 1;
      } else {
        if (kl !== 'MO_HO') thongKe.ketLuanLa += 1;
        thongKe.soMoHo += 1;
        oLoai.moHo += 1;
      }
      if (thongKe.mauBiLoai.length < 20) {
        thongKe.mauBiLoai.push({
          id: row.id,
          nhom4: row.nhom4,
          loai: row.loai,
          ketLuan: kl || 'KHONG_RO',
          nhomDeNghi: cc.nhomDeNghi || '',
          lyDo: cc.lyDo || '',
        });
      }
    }
  }
  return { dongGiu, thongKe };
}

export function phanTichThamSo(argv) {
  const layGiaTri = (cacTen) => {
    let ketQua = null;
    for (let i = 0; i < argv.length; i += 1) {
      const a = String(argv[i] ?? '');
      for (const ten of cacTen) {
        if (a.startsWith(`--${ten}=`)) {
          const val = a.slice(ten.length + 3);
          if (!val.trim()) {
            const err = new Error(`Thiếu giá trị cho --${ten}`);
            err.exitCode = 2;
            throw err;
          }
          ketQua = val;
          break;
        }
        if (a === `--${ten}`) {
          const next = i + 1 < argv.length ? String(argv[i + 1] ?? '') : '';
          if (!next.trim() || next.startsWith('--')) {
            const err = new Error(`Thiếu giá trị cho --${ten}`);
            err.exitCode = 2;
            throw err;
          }
          ketQua = next;
          i += 1;
          break;
        }
      }
    }
    return ketQua;
  };
  const vao = layGiaTri(['vao', 'tu-phan-a']);
  const tepChamCheo = layGiaTri(['tep-cham-cheo', 'cham-cheo']);
  const nguongRaw = layGiaTri(['nguong-giong']);
  let nguongGiong = 0.70;
  if (nguongRaw != null) {
    nguongGiong = Number(nguongRaw);
    if (!Number.isFinite(nguongGiong) || nguongGiong <= 0 || nguongGiong > 1) {
      const err = new Error(`Giá trị --nguong-giong không hợp lệ (phải trong khoảng (0, 1]): ${nguongRaw}`);
      err.exitCode = 2;
      throw err;
    }
  }
  const xuatDay = layGiaTri(['xuat-day']);
  return {
    vao,
    tepChamCheo,
    nguongGiong,
    xuatDay,
    json: argv.includes('--json'),
  };
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  try {
    const opts = phanTichThamSo(process.argv.slice(2));
    if (!opts.vao) {
      console.error('Thiếu --vao <duong-dan.jsonl> (hoặc --tu-phan-a <duong-dan.jsonl>)');
      process.exit(2);
    }
    if (opts.xuatDay != null) {
      const ktra = kiemTraDuongDanRaAnToan(opts.xuatDay);
      if (!ktra.ok) {
        console.error(ktra.lyDo);
        process.exit(2);
      }
    }
    const chiMucBoThu = xayChiMucBoThu3099();
    const kqKiem = kiemLoPhanA3099(opts.vao, {
      nguongGiong: opts.nguongGiong,
      chiMucBoThu,
    });
    let rowsChoRap = kqKiem.dongDat;
    let chamCheoThongKe = null;
    if (opts.tepChamCheo) {
      const { map, soDongCatDo, soDongTrungId } = docBanDoChamCheo(opts.tepChamCheo);
      if (map.size === 0) {
        console.error(`[cảnh báo] Tệp chấm chéo rỗng (0 bản ghi hợp lệ): ${opts.tepChamCheo}`);
      }
      const kqLoc = locTheoChamCheo(kqKiem.dongDat, map);
      rowsChoRap = kqLoc.dongGiu;
      chamCheoThongKe = { ...kqLoc.thongKe, soDongCatDo, soDongTrungId };
    }
    const kqThuHang = await doPhanBoThuHang(rowsChoRap);
    const kqRap = rapViDuDayTuPhanA({
      rowsDatCong: rowsChoRap,
      thuTuDocTheoId: kqThuHang.thuTuDocTheoId,
      chiMucBoThu,
      xuatDay: opts.xuatDay,
      phanBoThuHang: {
        phanBo: kqThuHang.phanBo,
        doiChungBoThuThat: kqThuHang.doiChungBoThuThat,
      },
      thongKeDoGiong: kqKiem.thongKeDoGiong,
    });

    const baoCao = {
      tongDong: kqKiem.tongDong,
      soDat: kqKiem.soDat,
      soTruot: kqKiem.soTruot,
      demLyDo: kqKiem.demLyDo,
      thongKeDoGiong: kqKiem.thongKeDoGiong,
      ...(chamCheoThongKe ? { chamCheo: chamCheoThongKe } : {}),
      phanBoThuHang: {
        tong: kqThuHang.tong,
        phanBo: kqThuHang.phanBo,
        doiChungBoThuThat: kqThuHang.doiChungBoThuThat,
      },
      rapG10: kqRap.manifest,
      outDir: kqRap.outDir,
      mauTruot: kqKiem.dongTruot.slice(0, 20),
    };

    if (opts.json) {
      console.log(JSON.stringify(baoCao, null, 2));
    } else {
      console.log(
        `kiem-va-rap-phan-a-3099: tongDong=${baoCao.tongDong} dat=${baoCao.soDat} truot=${baoCao.soTruot} ` +
        `thuHang=${JSON.stringify(baoCao.phanBoThuHang.phanBo)} rapViDu=${baoCao.rapG10.tongViDu}`,
      );
      if (chamCheoThongKe) {
        console.log(
          `  chamCheo: truoc=${chamCheoThongKe.tongTruocLoc} -> giuDAT=${chamCheoThongKe.soDat} ` +
          `(SAI=${chamCheoThongKe.soSai}, MO_HO=${chamCheoThongKe.soMoHo}, chuaCham=${chamCheoThongKe.chuaCham}, ` +
          `lechLoi=${chamCheoThongKe.lechLoi}, DE_NHAM=${JSON.stringify(chamCheoThongKe.theoLoai.DE_NHAM)})`,
        );
      }
      console.log(`  demLyDo=${JSON.stringify(baoCao.demLyDo)}`);
      console.log(`  doGiong(chiDongDat)=${JSON.stringify(baoCao.thongKeDoGiong.chiDongDat)}`);
      if (baoCao.outDir) {
        console.log(`  xuatDay=${baoCao.outDir} sha256All=${baoCao.rapG10.sha256.all}`);
      }
    }
  } catch (err) {
    console.error(err.message || String(err));
    process.exit(err.exitCode || 1);
  }
}
