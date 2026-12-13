// lib/tri-thuc/bo-di-bac/do-bac-thang.js — Chữ ký kết quả, chấm bậc thang T1/T2/T3 và làm ấm bộ nhớ đệm H4.
'use strict';

const crypto = require('node:crypto');

const { goiBac } = require('../goi-bac');
const { chuanMaBieu } = require('../bac-bieu');
const { PHIEN_BAN_H4, TRANG_THAI_H4, lamSachPhanTram, danhSachChuongDaPhuTuDien } = require('./nen-tang');
const { napKhoTienLe } = require('./tien-le-va-hop-dong');
const { diBacPhanLoai } = require('./pha-di-bac');

/** Tạo chữ ký sha256 ổn định của một lượt chạy H4 để kiểm định 3 lượt chạy khớp nhau. */
function chuKyKetQuaH4(kq) {
  const chuan = {
    trangThai: kq.trangThai,
    maChot: kq.maChot,
    bacDaChungMinh: kq.bacDaChungMinh,
    vetChon: (kq.vet || []).map((v) => v.chon),
    kiemVetDat: kq.kiemVet ? kq.kiemVet.dat : null,
    cauHoi: (kq.cauHoi || []).map((c) => c.noiDung),
    canFallbackDongCoCu: Boolean(kq.canFallbackDongCoCu),
  };
  return crypto.createHash('sha256').update(JSON.stringify(chuan)).digest('hex').slice(0, 16);
}

/**
 * Chấm một ca so với kỳ vọng bậc thang ADR-0004 (T1 / T2 / T3).
 */
function chamMotCaH4(ca, kq) {
  const kv = ca.kyVong || {};
  const lyDoSai = [];

  if (kv.trangThai && kq.trangThai !== kv.trangThai) {
    lyDoSai.push(`trangThai thực tế=${kq.trangThai} khác kỳ vọng=${kv.trangThai}`);
  }
  if (kv.maChot && kq.maChot !== kv.maChot) {
    lyDoSai.push(`maChot thực tế=${kq.maChot} khác kỳ vọng=${kv.maChot}`);
  }
  if (kv.phanNhom6) {
    const chonVet = (kq.vet || []).map((v) => chuanMaBieu(v.chon));
    const datPn6 = (kq.maChot && kq.maChot.startsWith(kv.phanNhom6))
      || chonVet.some((m) => m && m.startsWith(kv.phanNhom6));
    if (!datPn6) lyDoSai.push(`không đi qua phân nhóm 6 số ${kv.phanNhom6}`);
  }
  if (kv.bacDaChungMinh !== undefined && kq.bacDaChungMinh !== kv.bacDaChungMinh) {
    lyDoSai.push(`bacDaChungMinh thực tế=${kq.bacDaChungMinh} khác kỳ vọng=${kv.bacDaChungMinh}`);
  }
  if (kq.trangThai === TRANG_THAI_H4.CHOT && kq.kiemVet?.dat !== true) {
    lyDoSai.push('báo CHOT nhưng kiemVet.dat !== true');
  }
  if (kv.yeuCauXuyenTd === true) {
    const coTd = (kq.vet || []).some((v) => /:td\d+/.test(String(v.chon || '')));
    if (!coTd) lyDoSai.push('vết không đi qua nút tiêu đề quốc gia :tdN');
  }
  if (kv.canFallbackDongCoCu === true && kq.canFallbackDongCoCu !== true) {
    lyDoSai.push('thiếu cờ canFallbackDongCoCu=true cho chương chưa phủ từ điển');
  }

  return {
    dat: lyDoSai.length === 0,
    ketLuan: lyDoSai.length === 0 ? 'DUNG' : 'SAI',
    lyDoSai,
  };
}

/**
 * Đo bậc thang T1 / T2 / T3 theo cổng mở Chặng Đ1 H4:
 * - Chạy lặp mỗi ca `soLuot` lần (mặc định 3) và kiểm chữ ký khớp 100 phần trăm qua cả 3 lượt.
 * - Đích mở cổng: T2.sai === 0, T3.sai === 0, T1.sai === 0 và khopBaLuotTatCa === true.
 * @param {Array<{id: string, tang: 'T1'|'T2'|'T3', dauVao: object, kyVong: object}>} boCa
 * @param {{ soLuot?: number, chonBuoc?: Function, goiDu?: boolean, kemRuiRo?: boolean }} [opts]
 */
async function doBacThangH4(boCa = [], opts = {}) {
  const soLuot = Number.isInteger(opts.soLuot) && opts.soLuot >= 1 ? opts.soLuot : 3;
  const thongKe = {
    T1: { tong: 0, dung: 0, sai: 0 },
    T2: { tong: 0, dung: 0, sai: 0 },
    T3: { tong: 0, dung: 0, sai: 0 },
  };
  const chiTiet = [];
  let khopBaLuotTatCa = true;

  for (const ca of boCa) {
    const tang = ['T1', 'T2', 'T3'].includes(ca.tang) ? ca.tang : 'T1';
    const chuKyDs = [];
    let kqDau = null;

    for (let luot = 0; luot < soLuot; luot += 1) {
      const kq = await diBacPhanLoai(ca.dauVao, {
        chonBuoc: opts.chonBuoc,
        goiDu: opts.goiDu !== false,
        kemRuiRo: opts.kemRuiRo === true,
        kemGoiBaoVe: false,
      });
      if (luot === 0) kqDau = kq;
      chuKyDs.push(chuKyKetQuaH4(kq));
    }

    const khopLuot = new Set(chuKyDs).size === 1;
    if (!khopLuot) khopBaLuotTatCa = false;

    const cham = chamMotCaH4(ca, kqDau);
    thongKe[tang].tong += 1;
    if (cham.dat && khopLuot) thongKe[tang].dung += 1;
    else thongKe[tang].sai += 1;

    chiTiet.push({
      id: ca.id,
      tang,
      ketLuan: cham.dat && khopLuot ? 'DUNG' : 'SAI',
      trangThai: kqDau.trangThai,
      maChot: kqDau.maChot,
      bacDaChungMinh: kqDau.bacDaChungMinh,
      kiemVetDat: kqDau.kiemVet ? kqDau.kiemVet.dat : null,
      soBuocVet: (kqDau.vet || []).length,
      vetChon: (kqDau.vet || []).map((v) => v.chon),
      khopLuot,
      soLuot,
      chuKy: chuKyDs[0],
      lyDoSai: khopLuot ? cham.lyDoSai : [...cham.lyDoSai, 'chữ ký giữa các lượt chạy không khớp nhau'],
    });
  }

  const datCongH4 = thongKe.T1.sai === 0
    && thongKe.T2.sai === 0
    && thongKe.T3.sai === 0
    && khopBaLuotTatCa;

  return lamSachPhanTram({
    phienBan: PHIEN_BAN_H4,
    soLuotMoiCa: soLuot,
    tongCa: boCa.length,
    thongKe,
    khopBaLuotTatCa,
    datCongH4,
    chiTiet,
  });
}

/**
 * Làm ấm bộ nhớ đệm tĩnh của Bộ đi bậc H4 (96 tệp data/thuc-the, kho tiền lệ precedents.json và gói bậc mẫu)
 * trong bộ nhớ (0 ghi đĩa, 0 mạng, 0 LLM).
 */
function lamNongBoDiBac() {
  danhSachChuongDaPhuTuDien();
  napKhoTienLe();
  try {
    goiBac('bieu:3926', { du: true });
  } catch {
    /* bỏ qua nếu môi trường test thiếu bảng phụ */
  }
  return true;
}

module.exports = {
  chuKyKetQuaH4,
  chamMotCaH4,
  doBacThangH4,
  lamNongBoDiBac,
};
