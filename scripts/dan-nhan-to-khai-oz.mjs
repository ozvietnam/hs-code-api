#!/usr/bin/env node
/**
 * scripts/dan-nhan-to-khai-oz.mjs — V1 dán nhãn dòng hàng tờ khai Oz đúng/sai cho bài dạy thứ hai (#3099).
 * Chỉ chạy cục bộ trên vùng RIENG_TU (0 LLM ngoài, 0 đẩy dữ liệu tờ khai/mô tả ra repo, 0 ký tự phần trăm ASCII).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayLoHauKiemToKhai, kiemDuongDanAnToan } from './chay-lo-hau-kiem-to-khai.mjs';
import { khongDau, kiemBanGhiLotBoThu, xayChiMucBoThu3099 } from './kiem-lot-bo-thu-3099.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const KY_TU_CAM = String.fromCharCode(37);
const sachChu = (v) => {
  const s = String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  return s.includes(KY_TU_CAM) ? s.split(KY_TU_CAM).join(' phan tram') : s;
};
const docJsonl = (p) => fs.readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean).map((d) => JSON.parse(d));

const { hauKiemMotDongToKhai, chuanMa8DaKhai } = require(path.join(GOC, 'lib/tri-thuc/hau-kiem-to-khai-tham-chieu.js'));
const { nuaCuaSo, chuanSoThongBao, lyDoBanGhiHong } = require(path.join(GOC, 'lib/tri-thuc/chia-doi-tb-tchq.js'));
const { cheThongTin } = require(path.join(GOC, 'lib/tri-thuc/ghim-toa-do.js'));
const DK = require(path.join(GOC, 'lib/dieu-kien-so.js'));
const TV = require(path.join(GOC, 'lib/tu-vung.js'));
const { taxData } = require(path.join(GOC, 'lib/data.js'));

export const NHAN_TO_KHAI = Object.freeze({
  DUNG_CHAC: 'DUNG_CHAC',
  CO_THE_DUNG: 'CO_THE_DUNG',
  NGHI_SAI: 'NGHI_SAI',
  SAI: 'SAI',
  CHUA_DU_CAN_CU: 'CHUA_DU_CAN_CU',
});

export const NGUON_BANG_CHUNG = Object.freeze({
  CHUOI_KHOP_BLIND: 'CHUOI_KHOP_BLIND',
  TB_TCHQ_DUC: 'TB_TCHQ_DUC',
  CHUYEN_GIA: 'CHUYEN_GIA',
  NHAT_QUAN_OZ: 'NHAT_QUAN_OZ',
  CHUOI_LECH: 'CHUOI_LECH',
  NHIEU_MA_4SO_KHAC: 'NHIEU_MA_4SO_KHAC',
  MAU_THUAN_DIEU_KIEN_SO: 'MAU_THUAN_DIEU_KIEN_SO',
  AN_DINH_HAI_QUAN: 'AN_DINH_HAI_QUAN',
  CHUYEN_GIA_SAI: 'CHUYEN_GIA_SAI',
});

function laNamHopLe(nam, hieuLuc) {
  if (!hieuLuc || typeof hieuLuc !== 'object') return true;
  const tu = String(hieuLuc.tu || '').slice(0, 4);
  const den = String(hieuLuc.den || '').slice(0, 4);
  if (tu && Number(tu) > nam) return false;
  if (den && Number(den) < nam) return false;
  return true;
}

function ma8TuBanGhiBieu(row) {
  if (!row || typeof row !== 'object') return null;
  if (row.hsCode || row.ma8 || row.hs8) return chuanMa8DaKhai(row.hsCode || row.ma8 || row.hs8);
  if (row.cap && row.cap !== 'DONG') return null;
  if (typeof row.id === 'string' && row.id.startsWith('bieu:')) return chuanMa8DaKhai(row.id.slice(5));
  return chuanMa8DaKhai(row.so);
}

/**
 * Dựng bảng biểu theo năm khai từ data/luat-goc/bieu.jsonl (+ bieuLichSu nếu có).
 * Trả về object tra cứu kiểu taxMap[ma8] truyền thẳng vào hauKiemMotDongToKhai(..., { taxMap }).
 */
export function xayBangBieuTheoNam(namKhai, tuyChon = {}) {
  const nam = Number(namKhai) || 2026;
  const bieuRows = Array.isArray(tuyChon.bieuRows)
    ? tuyChon.bieuRows
    : docJsonl(path.join(GOC, 'data/luat-goc/bieu.jsonl'));
  const lichSuRows = Array.isArray(tuyChon.bieuLichSu)
    ? tuyChon.bieuLichSu
    : (typeof tuyChon.bieuLichSu === 'string' && tuyChon.bieuLichSu ? docJsonl(tuyChon.bieuLichSu) : []);
  const gocTax = tuyChon.taxMap || (typeof taxData === 'function' ? taxData() : taxData) || {};
  const out = {};

  for (const r of bieuRows) {
    const ma8 = ma8TuBanGhiBieu(r);
    if (!ma8) continue;
    if (laNamHopLe(nam, r.hieuLuc)) {
      out[ma8] = gocTax[ma8] || { hs8: ma8, descriptionVi: sachChu(r.nguyenVan || '') };
    }
  }
  for (const r of lichSuRows) {
    const ma8 = ma8TuBanGhiBieu(r);
    if (!ma8) continue;
    const khopNam = Array.isArray(r.nam)
      ? r.nam.map(Number).includes(nam)
      : (r.nam != null ? Number(r.nam) === nam : laNamHopLe(nam, r.hieuLuc));
    if (khopNam && !out[ma8]) {
      const moTaLichSu = sachChu(r.tenVi || r.nguyenVan || '');
      out[ma8] = moTaLichSu
        ? { hs8: ma8, descriptionVi: moTaLichSu }
        : (gocTax[ma8] || { hs8: ma8, descriptionVi: '' });
    }
  }
  return out;
}

/** Chỉ mục TB-TCHQ công khai thuộc nửa DUC (cấm chạm nửa THU). */
export function xayChiMucTienLeDuc(nguonPrecedents = null) {
  const raw = nguonPrecedents || JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
  const theoMoTa = new Map();
  const theoSoTb = new Map();
  for (const [keyHs, arr] of Object.entries(raw || {})) {
    const ds = Array.isArray(arr) ? arr : [arr];
    for (const r of ds) {
      if (!r || lyDoBanGhiHong(r)) continue;
      if (nuaCuaSo(r.tbTchqNumber) !== 'DUC') continue;
      const ma8 = chuanMa8DaKhai(r.hsCode || r.maHs || keyHs);
      if (!ma8) continue;
      const so = chuanSoThongBao(r.tbTchqNumber);
      if (so) {
        if (!theoSoTb.has(so)) theoSoTb.set(so, new Set());
        theoSoTb.get(so).add(ma8);
      }
      const tenChuan = khongDau(r.productName || '');
      if (tenChuan) {
        if (!theoMoTa.has(tenChuan)) theoMoTa.set(tenChuan, new Set());
        theoMoTa.get(tenChuan).add(ma8);
      }
    }
  }
  return { theoMoTa, theoSoTb };
}

function taoDuKienChoDieuKienSo(ma8, moTa, thuocTinhNgoai, opts = {}) {
  const ds = [];
  const daCoFact = new Set();
  if (Array.isArray(thuocTinhNgoai)) {
    for (const d of thuocTinhNgoai) {
      if (!d || !d.fact) continue;
      daCoFact.add(d.fact);
      ds.push({ ...d, nguon: d.nguon || 'KHACH', trangThai: d.trangThai || 'DA_CO' });
    }
  } else if (thuocTinhNgoai && typeof thuocTinhNgoai === 'object') {
    for (const [k, v] of Object.entries(thuocTinhNgoai)) {
      if (v === undefined || v === null || v === '') continue;
      daCoFact.add(k);
      if (v && typeof v === 'object' && 'giaTri' in v) {
        ds.push({ fact: k, nguon: 'KHACH', trangThai: 'DA_CO', ...v });
      } else {
        ds.push({ fact: k, giaTri: v, nguon: 'KHACH', trangThai: 'DA_CO' });
      }
    }
  }
  const dd = DK.duongDiDong8(ma8, opts);
  const factsCan = new Set();
  for (const g of dd.nhom || []) {
    for (const c of g.dieuKien || []) {
      for (const f of DK.factCuaDieuKien(c)) factsCan.add(f);
    }
  }
  for (const f of factsCan) {
    if (daCoFact.has(f)) continue;
    const kq = f === 'tenLoai' ? TV.docTenLoaiDayDu(moTa) : TV.docGiaTri(f, moTa);
    if (!kq || kq.giaTri === undefined || kq.giaTri === null) continue;
    ds.push({
      fact: f,
      giaTri: kq.giaTri,
      ...(kq.donVi ? { donVi: kq.donVi } : {}),
      ...(kq.op ? { op: kq.op } : {}),
      ...(kq.cacGiaTri ? { cacGiaTri: kq.cacGiaTri } : {}),
      nguon: 'KHACH',
      bangChung: kq.bangChung || '',
      trangThai: 'DA_CO',
    });
  }
  return ds;
}

/** Kiểm mâu thuẫn điều kiện số (`dieuKienSo`) của mã 8 số so với mô tả/thuộc tính hàng. */
export function kiemMauThuanDieuKienSo(ma8, moTa, thuocTinhNgoai = null, opts = {}) {
  const ma = chuanMa8DaKhai(ma8);
  if (!ma) return { mauThuan: false, coCanCuTatDinh: false, chiTiet: null };
  try {
    const duKien = taoDuKienChoDieuKienSo(ma, moTa, thuocTinhNgoai, opts);
    if (!duKien.length) return { mauThuan: false, coCanCuTatDinh: false, chiTiet: null };
    const r = DK.doiChieuDong8(ma, duKien, opts);
    return {
      mauThuan: r.ketQua === 'MAU_THUAN' && Boolean(r.coCanCuTatDinh),
      coCanCuTatDinh: Boolean(r.coCanCuTatDinh),
      chiTiet: r.ketQua,
    };
  } catch {
    return { mauThuan: false, coCanCuTatDinh: false, chiTiet: null };
  }
}

export function anDanhDongRa(banGhi) {
  return {
    stt: banGhi.stt,
    cumId: banGhi.cumId,
    namKhai: banGhi.namKhai,
    moTaHang: sachChu(banGhi.moTaHang),
    maDaKhai: banGhi.maDaKhai,
    maSauAnDinh: banGhi.maSauAnDinh || null,
    nhan: banGhi.nhan,
    duocDungDeDay: banGhi.duocDungDeDay,
    nguonBangChung: banGhi.nguonBangChung,
    oChuoiLuat: banGhi.oChuoiLuat,
    maTheoLuat: banGhi.maTheoLuat,
    maTonTaiTrongBieuNamKhai: banGhi.maTonTaiTrongBieuNamKhai,
    mauThuanDieuKienSo: banGhi.mauThuanDieuKienSo,
    soToKhaiNhatQuan: banGhi.soToKhaiNhatQuan,
    canCuCau: banGhi.canCuCau,
    lotBoThu1815: banGhi.lotBoThu1815,
  };
}

/** Dán nhãn toàn bộ lô dòng hàng Oz trong vùng riêng (0 LLM ngoài, chạy mù chuỗi luật theo năm khai). */
export async function danNhanLoToKhaiOz(dsDong = [], tuyChon = {}) {
  const rows = Array.isArray(dsDong) ? dsDong : [];
  const chiMucDuc = tuyChon.chiMucDuc || xayChiMucTienLeDuc(tuyChon.precedents || null);
  const chiMucBoThu = tuyChon.chiMucBoThu || (tuyChon.boKiemLotBoThu ? null : xayChiMucBoThu3099());
  const cacheBieu = new Map();
  const layBieuNam = (nam) => {
    if (!cacheBieu.has(nam)) cacheBieu.set(nam, xayBangBieuTheoNam(nam, tuyChon));
    return cacheBieu.get(nam);
  };

  // Thống kê nhất quán nội bộ theo cụm mô tả chuẩn hoá
  const cumMap = new Map();
  const chuanDong = rows.map((d, idx) => {
    const rawMoTa = sachChu(d.ten ?? d.tenKhaiBao ?? d.moTa ?? d.description ?? '');
    const moTaSach = sachChu(cheThongTin(rawMoTa));
    const cumKey = khongDau(moTaSach) || `row-${idx + 1}`;
    const ma8 = chuanMa8DaKhai(d.maDaKhai ?? d.hsCode ?? '');
    const ma4 = ma8 ? ma8.slice(0, 4) : null;
    const khoaToKhai = d.soToKhai ? String(d.soToKhai).trim() : `row-${d.stt ?? idx + 1}`;
    if (!cumMap.has(cumKey)) cumMap.set(cumKey, { ma8Set: new Set(), ma4Set: new Set(), toKhaiSet: new Set() });
    const c = cumMap.get(cumKey);
    if (ma8) c.ma8Set.add(ma8);
    if (ma4) c.ma4Set.add(ma4);
    c.toKhaiSet.add(khoaToKhai);
    return { goc: d, stt: d.stt ?? (idx + 1), moTaSach, cumKey, ma8, ma4 };
  });

  const cumIdMap = new Map();
  let nextCum = 1;
  const ketQua = [];

  for (const item of chuanDong) {
    const d = item.goc;
    const namKhai = Number(d.namKhai ?? d.nam ?? tuyChon.namMacDinh) || 2026;
    const taxNam = layBieuNam(namKhai);
    const maTonTai = Boolean(item.ma8 && taxNam[item.ma8]);
    const cumStats = cumMap.get(item.cumKey);
    if (!cumIdMap.has(item.cumKey)) cumIdMap.set(item.cumKey, `cum-${nextCum++}`);
    const cumId = cumIdMap.get(item.cumKey);

    const kqHk = typeof tuyChon.hauKiemDong === 'function'
      ? await tuyChon.hauKiemDong({ ...d, stt: item.stt, ten: item.moTaSach, maDaKhai: item.ma8 }, { taxMap: taxNam, namKhai })
      : await hauKiemMotDongToKhai(
          { stt: item.stt, ten: item.moTaSach, maDaKhai: item.ma8, thuocTinhDaXacMinh: d.thuocTinhDaXacMinh },
          { taxMap: taxNam, ...(tuyChon.tuyChonHauKiem || {}) },
        );

    // Tín hiệu TB-TCHQ công khai nửa DUC
    const soTb = chuanSoThongBao(d.soTb ?? d.tbTchqNumber ?? '');
    const khopTheoSo = Boolean(soTb && item.ma8 && chiMucDuc.theoSoTb.get(soTb)?.has(item.ma8));
    const khopTheoMoTa = Boolean(item.ma8 && chiMucDuc.theoMoTa.get(item.cumKey)?.has(item.ma8));
    const khopTbTchqDuc = khopTheoSo || khopTheoMoTa;

    // Tín hiệu mâu thuẫn điều kiện số
    const kqDk = tuyChon.kiemDieuKienSoFn
      ? tuyChon.kiemDieuKienSoFn(item.ma8, item.moTaSach, d.thuocTinhDaXacMinh || d.duKien)
      : kiemMauThuanDieuKienSo(item.ma8, item.moTaSach, d.thuocTinhDaXacMinh || d.duKien, tuyChon.optsDieuKienSo || {});

    const maSauAnDinh = chuanMa8DaKhai(d.maSauAnDinh ?? '');
    const biAnDinh = Boolean(d.biAnDinh) || Boolean(maSauAnDinh && item.ma8 && maSauAnDinh !== item.ma8);
    const chuyenGia = String(d.chuyenGiaXacNhan || '').toUpperCase();
    const nhatQuanMotMa8 = cumStats.ma8Set.size === 1 && cumStats.toKhaiSet.size >= 2;
    const nhieuMaKhac4So = cumStats.ma4Set.size > 1;

    const nguon = [];
    if (biAnDinh) nguon.push(NGUON_BANG_CHUNG.AN_DINH_HAI_QUAN);
    if (chuyenGia === 'SAI') nguon.push(NGUON_BANG_CHUNG.CHUYEN_GIA_SAI);
    if (kqHk.o === 'KHOP' && Array.isArray(kqHk.canCuCau) && kqHk.canCuCau.length > 0) nguon.push(NGUON_BANG_CHUNG.CHUOI_KHOP_BLIND);
    if (khopTbTchqDuc) nguon.push(NGUON_BANG_CHUNG.TB_TCHQ_DUC);
    if (chuyenGia === 'DUNG') nguon.push(NGUON_BANG_CHUNG.CHUYEN_GIA);
    if (kqHk.o === 'LECH') nguon.push(NGUON_BANG_CHUNG.CHUOI_LECH);
    if (nhieuMaKhac4So) nguon.push(NGUON_BANG_CHUNG.NHIEU_MA_4SO_KHAC);
    if (kqDk.mauThuan) nguon.push(NGUON_BANG_CHUNG.MAU_THUAN_DIEU_KIEN_SO);
    if (nhatQuanMotMa8) nguon.push(NGUON_BANG_CHUNG.NHAT_QUAN_OZ);

    const coTinHieuNghiSai = kqHk.o === 'LECH' || nhieuMaKhac4So || kqDk.mauThuan;
    let nhan = NHAN_TO_KHAI.CHUA_DU_CAN_CU;
    let duocDungDeDay = 'KHONG';
    if (biAnDinh || chuyenGia === 'SAI') {
      nhan = NHAN_TO_KHAI.SAI;
      duocDungDeDay = maSauAnDinh ? 'AM_TINH_CO_CAP_DUNG_SAI' : 'AM_TINH';
    } else if (chuyenGia === 'DUNG') {
      nhan = NHAN_TO_KHAI.DUNG_CHAC;
      duocDungDeDay = 'DAP_AN';
    } else if (coTinHieuNghiSai) {
      nhan = NHAN_TO_KHAI.NGHI_SAI;
      duocDungDeDay = 'HANG_DOI_CHUYEN_GIA';
    } else if (nguon.includes(NGUON_BANG_CHUNG.CHUOI_KHOP_BLIND) || khopTbTchqDuc) {
      nhan = NHAN_TO_KHAI.DUNG_CHAC;
      duocDungDeDay = 'DAP_AN';
    } else if (kqHk.o === 'THIEU_DU_KIEN' && maTonTai && nhatQuanMotMa8) {
      nhan = NHAN_TO_KHAI.CO_THE_DUNG;
      duocDungDeDay = 'DOT_SAU_TRONG_SO_THAP';
    }

    const lot = chiMucBoThu ? kiemBanGhiLotBoThu({ id: `oz-${item.stt}`, nguonId: soTb, moTa: item.moTaSach }, chiMucBoThu) : null;
    ketQua.push(anDanhDongRa({
      stt: item.stt,
      cumId,
      namKhai,
      moTaHang: item.moTaSach,
      maDaKhai: item.ma8,
      maSauAnDinh: maSauAnDinh || null,
      nhan,
      duocDungDeDay,
      nguonBangChung: nguon,
      oChuoiLuat: kqHk.o,
      maTheoLuat: kqHk.maTheoLuat || null,
      maTonTaiTrongBieuNamKhai: maTonTai,
      mauThuanDieuKienSo: Boolean(kqDk.mauThuan),
      soToKhaiNhatQuan: cumStats.toKhaiSet.size,
      canCuCau: Array.isArray(kqHk.canCuCau) ? kqHk.canCuCau.map((c) => ({ idCau: c.idCau, trich: sachChu(c.trich) })) : [],
      lotBoThu1815: lot ? lot.loai : null,
    }));
  }

  return { ketQua, tomTat: tongHopChiSoCongKhai(ketQua) };
}

function tronNgauNhienCoHat(arr, seed = 3099) {
  const kq = [...arr];
  let s = (Number(seed) || 1) >>> 0;
  for (let i = kq.length - 1; i > 0; i -= 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s - Math.floor(s / (i + 1)) * (i + 1);
    [kq[i], kq[j]] = [kq[j], kq[i]];
  }
  return kq;
}

/** Rút 50 dòng phân tầng (20 DUNG_CHAC, 15 CO_THE_DUNG, 15 NGHI_SAI) và tạo bản chấm mù không lộ nhãn máy. */
export function rutMau50PhanTang(dsKetQua = [], { seed = 3099 } = {}) {
  const chiTieu = [
    [NHAN_TO_KHAI.DUNG_CHAC, 20],
    [NHAN_TO_KHAI.CO_THE_DUNG, 15],
    [NHAN_TO_KHAI.NGHI_SAI, 15],
  ];
  const daChon = [];
  const thongKeMau = {};
  for (const [nhan, hanMuc] of chiTieu) {
    const nhom = tronNgauNhienCoHat(dsKetQua.filter((r) => r.nhan === nhan), seed + hanMuc);
    const lay = nhom.slice(0, hanMuc);
    thongKeMau[nhan] = lay.length;
    daChon.push(...lay);
  }
  const thuTuCham = tronNgauNhienCoHat(daChon, seed + 7);
  const mauChamMu = thuTuCham.map((r, idx) => ({
    sttCham: idx + 1,
    sttGoc: r.stt,
    namKhai: r.namKhai,
    moTaHang: r.moTaHang,
    maDaKhai: r.maDaKhai,
    chuyenGiaDanhGia: null,
  }));
  const dapAnMay = thuTuCham.map((r, idx) => ({ sttCham: idx + 1, sttGoc: r.stt, nhan: r.nhan, nguonBangChung: r.nguonBangChung }));
  return { tongMau: mauChamMu.length, thongKeMau, mauChamMu, dapAnMay };
}

/** Chỉ trả số đếm tổng công khai (0 tên khách, 0 MST, 0 mô tả hàng, 0 ký tự phần trăm ASCII). */
export function tongHopChiSoCongKhai(dsKetQua = []) {
  const theoNhan = { DUNG_CHAC: 0, CO_THE_DUNG: 0, NGHI_SAI: 0, SAI: 0, CHUA_DU_CAN_CU: 0 };
  const theoNguonBangChung = {};
  const dungChacTheoNguonChinh = {
    chuoiKhopBlind: 0,
    tbTchqDucKhiThieuDuKien: 0,
    chuyenGiaKhiThieuDuKien: 0,
    vuaChuoiVuaBangChungNgoai: 0,
  };
  const cumTap = new Set();
  let soLotBoThu1815 = 0;

  for (const r of dsKetQua) {
    theoNhan[r.nhan] = (theoNhan[r.nhan] || 0) + 1;
    if (r.cumId) cumTap.add(r.cumId);
    if (r.lotBoThu1815) soLotBoThu1815 += 1;
    for (const n of r.nguonBangChung || []) theoNguonBangChung[n] = (theoNguonBangChung[n] || 0) + 1;
    if (r.nhan === NHAN_TO_KHAI.DUNG_CHAC) {
      const s = new Set(r.nguonBangChung || []);
      const coChuoi = s.has(NGUON_BANG_CHUNG.CHUOI_KHOP_BLIND);
      const coDuc = s.has(NGUON_BANG_CHUNG.TB_TCHQ_DUC);
      const coCg = s.has(NGUON_BANG_CHUNG.CHUYEN_GIA);
      if (coChuoi && (coDuc || coCg)) dungChacTheoNguonChinh.vuaChuoiVuaBangChungNgoai += 1;
      else if (coChuoi) dungChacTheoNguonChinh.chuoiKhopBlind += 1;
      else if (coDuc) dungChacTheoNguonChinh.tbTchqDucKhiThieuDuKien += 1;
      else if (coCg) dungChacTheoNguonChinh.chuyenGiaKhiThieuDuKien += 1;
    }
  }
  return {
    tongDong: dsKetQua.length,
    tongCumHang: cumTap.size,
    theoNhan,
    theoNguonBangChung,
    dungChacTheoNguonChinh,
    soLotBoThu1815,
    chiSoSanhLoHauKiem: typeof chayLoHauKiemToKhai === 'function',
  };
}

export function docThamSoDanNhan(argv = []) {
  const kq = { namMacDinh: 2026, seed: 3099 };
  const map = { '--vao': 'vao', '--ra': 'ra', '--tom-tat': 'tomTat', '--mau-50': 'mau50', '--bieu-lich-su': 'bieuLichSu', '--nam': 'namMacDinh', '--seed': 'seed' };
  for (let i = 0; i < argv.length; i += 1) {
    const tok = String(argv[i] || '');
    const eq = tok.indexOf('=');
    const key = map[eq >= 0 ? tok.slice(0, eq) : tok];
    if (!key) continue;
    const val = eq >= 0 ? tok.slice(eq + 1) : argv[++i];
    if (key === 'namMacDinh') {
      const n = Number(String(val ?? '').trim());
      kq[key] = Number.isFinite(n) && n > 0 ? n : 2026;
    } else if (key === 'seed') {
      const s = String(val ?? '').trim();
      const n = Number(s);
      kq[key] = s !== '' && Number.isFinite(n) ? n : 3099;
    } else {
      kq[key] = String(val || '');
    }
  }
  return kq;
}

export async function chayCliDanNhan(argv = [], tuyChon = {}) {
  const ts = docThamSoDanNhan(argv);
  if (!ts.vao || !ts.ra || !ts.tomTat) throw new Error('THIEU_THAM_SO: can --vao, --ra va --tom-tat');
  const dsCheck = [ts.vao, ts.ra, ts.tomTat];
  if (ts.mau50) dsCheck.push(ts.mau50);
  if (ts.bieuLichSu) dsCheck.push(ts.bieuLichSu);
  kiemDuongDanAnToan(dsCheck, tuyChon.gocRepo || GOC);

  for (const f of [ts.ra, ts.tomTat, ...(ts.mau50 ? [ts.mau50] : [])]) {
    fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true });
  }
  const { ketQua, tomTat } = await danNhanLoToKhaiOz(docJsonl(ts.vao), {
    namMacDinh: ts.namMacDinh,
    ...(ts.bieuLichSu ? { bieuLichSu: ts.bieuLichSu } : {}),
    ...tuyChon,
  });
  fs.writeFileSync(ts.ra, ketQua.map((r) => sachChu(JSON.stringify(r))).join('\n') + (ketQua.length ? '\n' : ''), 'utf8');
  let mauInfo = null;
  if (ts.mau50) {
    const mau = rutMau50PhanTang(ketQua, { seed: ts.seed });
    fs.writeFileSync(ts.mau50, sachChu(JSON.stringify(mau, null, 2) + '\n'), 'utf8');
    mauInfo = { tongMau: mau.tongMau, thongKeMau: mau.thongKeMau };
  }
  const tomTatRa = { ...tomTat, ...(mauInfo ? { mau50: mauInfo } : {}) };
  fs.writeFileSync(ts.tomTat, sachChu(JSON.stringify(tomTatRa, null, 2) + '\n'), 'utf8');
  return tomTatRa;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  chayCliDanNhan(process.argv.slice(2))
    .then((tt) => console.log(sachChu(JSON.stringify(tt))))
    .catch((err) => { console.error(sachChu(String(err?.message || err))); process.exit(1); });
}
