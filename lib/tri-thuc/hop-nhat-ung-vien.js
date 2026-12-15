// lib/tri-thuc/hop-nhat-ung-vien.js — Phễu hợp nhất 7 kênh tất định và Cầu nối Loại trừ Đồ thị (ADR-0016).
// Không gọi LLM, không gọi mạng, không ghi data/, không hardcode bảng ánh xạ mã HS.
'use strict';

const path = require('node:path');
const { timCau } = require('./chi-muc');
const { searchCandidates } = require('../search-utils');
const { timTriThuc } = require('./cua-vao-cong');
const { tradeClassifyHints } = require('../trade-classify-hints');
const { searchPrecedents } = require('../precedent-search');
const { matchByText } = require('../confusion-pairs');
const { lienTuong, lienTuongTuCum } = require('./lien-tuong');
const { loaiTruRa, loaiTruNhom } = require('./loai-tru');
const { thongTinNutBieu } = require('./bac-bieu');
const { chu } = require('./ghim-toa-do');
const { napNghiaCanh } = require('../so-vet/kiem');
const { userAskedForChapter98 } = require('../chapter98');
const { xoaKhuonMauHanhChinh } = require('./bo-khuon-mau');

const KENH_TIM_UNG_VIEN = Object.freeze({
  K_CAU_LUAT: 'K_CAU_LUAT',
  K_BIEU_THUE: 'K_BIEU_THUE',
  K_THUC_THE: 'K_THUC_THE',
  K_THUONG_MAI: 'K_THUONG_MAI',
  K_TIEN_LE: 'K_TIEN_LE',
  K_DE_NHAM: 'K_DE_NHAM',
  K_LIEN_TUONG: 'K_LIEN_TUONG',
  K_LOAI_TRU_DO_THI: 'K_LOAI_TRU_DO_THI',
});

const NAM_KENH_DAU = [
  KENH_TIM_UNG_VIEN.K_CAU_LUAT,
  KENH_TIM_UNG_VIEN.K_BIEU_THUE,
  KENH_TIM_UNG_VIEN.K_THUC_THE,
  KENH_TIM_UNG_VIEN.K_THUONG_MAI,
  KENH_TIM_UNG_VIEN.K_TIEN_LE,
];

const TRONG_SO_KENH = {
  [KENH_TIM_UNG_VIEN.K_THUONG_MAI]: 30,
  [KENH_TIM_UNG_VIEN.K_THUC_THE]: 26,
  [KENH_TIM_UNG_VIEN.K_DE_NHAM]: 24,
  [KENH_TIM_UNG_VIEN.K_BIEU_THUE]: 22,
  [KENH_TIM_UNG_VIEN.K_TIEN_LE]: 18,
  [KENH_TIM_UNG_VIEN.K_CAU_LUAT]: 16,
  [KENH_TIM_UNG_VIEN.K_LIEN_TUONG]: 14,
  [KENH_TIM_UNG_VIEN.K_LOAI_TRU_DO_THI]: 16,
};

const TU_DUNG_LOAI_TRU = new Set([
  'bằng', 'bang', 'dùng', 'dung', 'cho', 'trong', 'để', 'de', 'của', 'cua',
  'và', 'va', 'hoặc', 'hoac', 'các', 'cac', 'loại', 'loai', 'những', 'nhung',
  'có', 'co', 'không', 'khong', 'với', 'voi', 'từ', 'tu', 'đến', 'den',
  'trên', 'tren', 'dưới', 'duoi', 'làm', 'lam', 'khi', 'như', 'nhu', 'một', 'mot',
  'công', 'cong', 'suất', 'suat', 'kích', 'kich', 'thước', 'thuoc', 'nhóm', 'nhom',
  'chương', 'chuong', 'phần', 'phan', 'khác', 'khac', 'gắn', 'gan',
]);

const GOC_LUAT = path.join(__dirname, '..', '..', 'data', 'luat-goc');
const TAP_TU_RONG = new Set();
let CHI_MUC_LOAI_SANG = null;

function laChuoi4ChuSo(ma4) {
  if (typeof ma4 !== 'string' || ma4.length !== 4) return false;
  const c0 = ma4.charCodeAt(0);
  const c1 = ma4.charCodeAt(1);
  const c2 = ma4.charCodeAt(2);
  const c3 = ma4.charCodeAt(3);
  return c0 >= 48 && c0 <= 57
    && c1 >= 48 && c1 <= 57
    && c2 >= 48 && c2 <= 57
    && c3 >= 48 && c3 <= 57;
}

function chiMucLoaiSang() {
  if (CHI_MUC_LOAI_SANG) return CHI_MUC_LOAI_SANG;
  const theoNut = new Map();
  const theoCau = new Map();
  const ma4BieuCache = new Map();
  const tenNhom4Cache = new Map();
  const tapTuTenNhom4Cache = new Map();
  const hatGiongCache = new Map();

  const coTrongBieuNoiBo = (ma4) => {
    if (!laChuoi4ChuSo(ma4)) return false;
    let co = ma4BieuCache.get(ma4);
    if (co === undefined) {
      co = Boolean(thongTinNutBieu(ma4));
      ma4BieuCache.set(ma4, co);
    }
    return co;
  };

  for (const e of napNghiaCanh(GOC_LUAT).canh) {
    if (e.trangThai !== 'KHOP' || e.loai !== 'LOAI_SANG') continue;
    if (!/^bieu:\d{4}/.test(String(e.den || ''))) continue;
    const nut = String(e.tu || '').split('#')[0];
    if (!theoNut.has(nut)) theoNut.set(nut, []);
    theoNut.get(nut).push(e);
    const nhom4Dich = rutMa4TuId(e.den);
    if (nhom4Dich && coTrongBieuNoiBo(nhom4Dich)) {
      let dsDich = theoCau.get(e.tu);
      if (!dsDich) {
        dsDich = [];
        theoCau.set(e.tu, dsDich);
      }
      if (!dsDich.includes(nhom4Dich)) dsDich.push(nhom4Dich);
    }
  }
  CHI_MUC_LOAI_SANG = {
    theoNut,
    theoCau,
    ma4BieuCache,
    tenNhom4Cache,
    tapTuTenNhom4Cache,
    hatGiongCache,
  };
  return CHI_MUC_LOAI_SANG;
}

function rutMa4TuId(id) {
  const m = /^(?:bieu|nhom|pn|sen|wco):(\d{4,8})(?::|$)/.exec(String(id || '').trim());
  return m ? m[1].slice(0, 4) : null;
}

function rutMa4TuHs(hs) {
  const digits = String(hs || '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(0, 4) : null;
}

function ma4CoTrongBieu(ma4) {
  if (!laChuoi4ChuSo(ma4)) return false;
  const { ma4BieuCache } = chiMucLoaiSang();
  let co = ma4BieuCache.get(ma4);
  if (co === undefined) {
    co = Boolean(thongTinNutBieu(ma4));
    ma4BieuCache.set(ma4, co);
  }
  return co;
}

function ma4HopLe(ma4, choPhepChuong98) {
  if (!laChuoi4ChuSo(ma4)) return false;
  if (!choPhepChuong98 && ma4.charCodeAt(0) === 57 && ma4.charCodeAt(1) === 56) return false;
  return ma4CoTrongBieu(ma4);
}

function layTenNhom4(ma4) {
  const { tenNhom4Cache } = chiMucLoaiSang();
  let ten = tenNhom4Cache.get(ma4);
  if (ten === undefined) {
    ten = chu(`bieu:${ma4}`) || null;
    tenNhom4Cache.set(ma4, ten);
  }
  return ten;
}

function tachTuCoNghia(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2 && !TU_DUNG_LOAI_TRU.has(t));
}

function layTapTuTenDich(ma4) {
  const { tapTuTenNhom4Cache } = chiMucLoaiSang();
  let tap = tapTuTenNhom4Cache.get(ma4);
  if (tap === undefined) {
    const ten = layTenNhom4(ma4);
    tap = ten ? new Set(tachTuCoNghia(ten)) : TAP_TU_RONG;
    tapTuTenNhom4Cache.set(ma4, tap);
  }
  return tap;
}

function coItNhatTuTrung(tapA, tapB, nguong) {
  if (nguong <= 0) return true;
  if (!tapA || !tapB || tapA.size < nguong || tapB.size < nguong) return false;
  const nho = tapA.size <= tapB.size ? tapA : tapB;
  const lon = nho === tapA ? tapB : tapA;
  let dem = 0;
  for (const t of nho) {
    if (lon.has(t)) {
      dem += 1;
      if (dem >= nguong) return true;
    }
  }
  return false;
}

/**
 * Tách cụm danh từ lõi đầu câu theo mốc thuộc tính/công dụng tiếng Việt (không chứa bảng HS).
 */
function rutCumPhu(truyVan, ketQuaCongB0) {
  const ds = [];
  const them = (s) => {
    const sach = String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (sach.length >= 2 && sach !== truyVan && !ds.includes(sach)) ds.push(sach);
  };
  if (ketQuaCongB0?.cauTruyVanCuaA) them(ketQuaCongB0.cauTruyVanCuaA);

  const dau = truyVan
    .split(/\s+(?:bằng|dung\s+tích|công\s+suất|kích\s+thước|đường\s+kính|áp\s+suất|điện\s+áp|giao\s+tiếp|dùng\s+(?:cho|trong|để|riêng)|loại|model|đóng|gốc|cổng|vỏ|thân|hành\s+trình|tác\s+động|có\s+cốt|cách\s+điện|gắn)\b/iu)[0]
    .trim();
  const tu = dau.split(/\s+/).filter(Boolean);
  if (tu.length >= 2) them(dau);
  if (tu.length >= 4) them(tu.slice(0, 3).join(' '));
  return ds.slice(0, 2);
}

function chuanHoaMa4(dsTho, choPhepChuong98) {
  const thay = new Set();
  const ra = [];
  for (const ma of dsTho) {
    if (!ma4HopLe(ma, choPhepChuong98) || thay.has(ma)) continue;
    thay.add(ma);
    ra.push(ma);
  }
  return ra;
}

async function chayKenhAnToan(tenKenh, ham, kenhDaChay, loiKenh) {
  try {
    const kq = await ham();
    kenhDaChay.push(tenKenh);
    return kq;
  } catch (err) {
    loiKenh.push({ kenh: tenKenh, loi: err?.message || String(err) });
    return null;
  }
}

function ghiNhanKenh(hoSoTheoMa, dsMa4, tenKenh, phanGhiChu = null, { buHang = 0 } = {}) {
  for (let i = 0; i < dsMa4.length; i += 1) {
    const ma4 = dsMa4[i];
    const hang = i + 1 + buHang;
    let muc = hoSoTheoMa.get(ma4);
    if (!muc) {
      muc = {
        ma4,
        tenNhom: layTenNhom4(ma4),
        hangTheoKenh: new Map(),
        hangTotNhat: hang,
        kenhTimThay: [],
        laDichLoaiTruTu: [],
        laHatGiongChinh: false,
      };
      hoSoTheoMa.set(ma4, muc);
    }
    const hangCu = muc.hangTheoKenh.get(tenKenh);
    if (hangCu == null || hang < hangCu) muc.hangTheoKenh.set(tenKenh, hang);
    if (hang < muc.hangTotNhat) muc.hangTotNhat = hang;
    if (!muc.kenhTimThay.includes(tenKenh)) muc.kenhTimThay.push(tenKenh);
    if (tenKenh === KENH_TIM_UNG_VIEN.K_THUONG_MAI || tenKenh === KENH_TIM_UNG_VIEN.K_THUC_THE) {
      if (hang <= 3) muc.laHatGiongChinh = true;
    }
    if (phanGhiChu) phanGhiChu(muc);
  }
}

function tinhDiemMuc(muc, trongSoBoSung = null) {
  let diemKenh = 0;
  for (const [kenh, hang] of muc.hangTheoKenh.entries()) {
    const trongSo = (trongSoBoSung && trongSoBoSung[kenh] != null) ? trongSoBoSung[kenh] : (TRONG_SO_KENH[kenh] || 12);
    diemKenh += trongSo / (hang + 0.5);
  }
  const daDang = muc.kenhTimThay.length * 14;
  const thuHang = 18 / (muc.hangTotNhat + 0.5);
  const hatGiong = muc.laHatGiongChinh ? 12 : 0;
  const chiLoaiTru = muc.kenhTimThay.length === 1 && muc.kenhTimThay[0] === KENH_TIM_UNG_VIEN.K_LOAI_TRU_DO_THI;
  const cauLoaiTru = !chiLoaiTru && muc.laDichLoaiTruTu.length
    ? 8 + Math.min(muc.laDichLoaiTruTu.length, 3) * 2
    : 0;
  return Math.round((diemKenh + daDang + thuHang + hatGiong + cauLoaiTru) * 100) / 100;
}

function chonHatGiongLoaiTru(ketQuaTheoKenh, hoSoTheoMa, dsKenhBoSung = [], trongSoBoSung = null) {
  const hatGiong = new Set();
  for (const kenh of [...NAM_KENH_DAU, ...dsKenhBoSung]) {
    const ds = ketQuaTheoKenh.get(kenh) || [];
    for (const ma4 of ds.slice(0, 3)) hatGiong.add(ma4);
  }
  const xepHangTam = [...hoSoTheoMa.values()]
    .map((m) => ({ ma4: m.ma4, diem: tinhDiemMuc(m, trongSoBoSung), hang: m.hangTotNhat }))
    .sort((a, b) => (b.diem - a.diem) || (a.hang - b.hang) || a.ma4.localeCompare(b.ma4));
  for (const m of xepHangTam.slice(0, 4)) hatGiong.add(m.ma4);
  return [...hatGiong];
}

function hoSoHatGiongLoaiTru(ma4Goc) {
  const { theoNut, hatGiongCache } = chiMucLoaiSang();
  let hoSo = hatGiongCache.get(ma4Goc);
  if (hoSo) return hoSo;

  const ra = [];
  for (const r of loaiTruRa(ma4Goc)) {
    const dsDen = r.den || [];
    const soDichCungCau = dsDen.length;
    const dsDich = [];
    for (const denId of dsDen) {
      const m = rutMa4TuId(denId);
      if (m && m !== ma4Goc && ma4CoTrongBieu(m)) dsDich.push(m);
    }
    if (!dsDich.length) continue;
    const vanBan = chu(r.id) || '';
    const coVanBan = Boolean(vanBan);
    ra.push({
      id: r.id,
      dsDich,
      soDichCungCau,
      coVanBan,
      tapTu: (coVanBan && soDichCungCau <= 4) ? new Set(tachTuCoNghia(vanBan)) : null,
    });
  }

  const nhom = [];
  for (const nut of loaiTruNhom(ma4Goc)) {
    const dsCanh = theoNut.get(nut) || [];
    const soDichCungCau = dsCanh.length;
    if (!soDichCungCau) continue;
    const vanBanNut = chu(nut) || '';
    let tapTuNut = null;
    for (const e of dsCanh) {
      const nhom4Dich = rutMa4TuId(e.den);
      if (!nhom4Dich || nhom4Dich === ma4Goc || !ma4CoTrongBieu(nhom4Dich)) continue;
      const dk = e.dieuKien || '';
      const vanBan = [vanBanNut, dk].join(' ');
      const coVanBan = Boolean(vanBan);
      let tapTu = null;
      if (coVanBan && soDichCungCau <= 4) {
        if (!dk) {
          if (!tapTuNut) tapTuNut = new Set(tachTuCoNghia(vanBan));
          tapTu = tapTuNut;
        } else {
          tapTu = new Set(tachTuCoNghia(vanBan));
        }
      }
      nhom.push({
        tu: e.tu,
        nhom4Dich,
        soDichCungCau,
        coVanBan,
        tapTu,
      });
    }
  }

  hoSo = { ra, nhom };
  hatGiongCache.set(ma4Goc, hoSo);
  return hoSo;
}

function chayCauNoiLoaiTruDoThi({ hatGiong, cauLuatDaKhop, hoSoTheoMa, tapTuTruyVan, choPhepChuong98 }) {
  const { theoCau } = chiMucLoaiSang();
  const nguongTrung = tapTuTruyVan.size <= 3 ? 1 : 2;
  const danhSachThem = [];
  const capDaGhi = new Set();
  const cauKhopId = new Set((cauLuatDaKhop || []).map((c) => c.id));

  const xetDich = (ma4Goc, nhom4Dich, coVanBan, tapTuDieuKien, daKhopTrucTiep, soDichCungCau = 1) => {
    if (!nhom4Dich || nhom4Dich === ma4Goc) return;
    if (!choPhepChuong98 && nhom4Dich.charCodeAt(0) === 57 && nhom4Dich.charCodeAt(1) === 56) return;
    if (!ma4CoTrongBieu(nhom4Dich)) return;
    const khoa = `${ma4Goc}->${nhom4Dich}`;
    if (capDaGhi.has(khoa)) return;
    const daCoTrongGio = hoSoTheoMa.has(nhom4Dich);
    if (!daCoTrongGio && !daKhopTrucTiep) {
      if (soDichCungCau > 4 || !coVanBan || tapTuTruyVan.size < nguongTrung) return;
      if (!coItNhatTuTrung(tapTuTruyVan, tapTuDieuKien, nguongTrung)) return;
      if (!coItNhatTuTrung(tapTuTruyVan, layTapTuTenDich(nhom4Dich), nguongTrung)) return;
    }
    capDaGhi.add(khoa);
    danhSachThem.push({
      ma4Goc,
      nhom4Dich,
      daCoTrongGio,
      uuTien: daCoTrongGio ? 1 : (daKhopTrucTiep ? 2 : 3),
    });
  };

  for (const ma4Goc of hatGiong) {
    const hoSo = hoSoHatGiongLoaiTru(ma4Goc);
    for (const r of hoSo.ra) {
      const daKhop = cauKhopId.has(r.id);
      for (const nhom4Dich of r.dsDich) {
        xetDich(ma4Goc, nhom4Dich, r.coVanBan, r.tapTu, daKhop, r.soDichCungCau);
      }
    }
    for (const e of hoSo.nhom) {
      const daKhop = cauKhopId.has(e.tu);
      xetDich(ma4Goc, e.nhom4Dich, e.coVanBan, e.tapTu, daKhop, e.soDichCungCau);
    }
  }

  for (const c of cauLuatDaKhop || []) {
    const ma4Goc = rutMa4TuId(c.id) || rutMa4TuId(c.nut);
    if (!ma4HopLe(ma4Goc, choPhepChuong98)) continue;
    const dsDich = theoCau.get(c.id);
    if (!dsDich) continue;
    for (const nhom4Dich of dsDich) {
      xetDich(ma4Goc, nhom4Dich, false, null, true, 1);
    }
  }

  danhSachThem.sort((a, b) => a.uuTien - b.uuTien || a.nhom4Dich.localeCompare(b.nhom4Dich));
  const maDichDaCo = [];
  const maDichMoi = [];
  const nguonTheoDich = new Map();
  for (const item of danhSachThem) {
    if (!nguonTheoDich.has(item.nhom4Dich)) {
      if (!item.daCoTrongGio && maDichMoi.length >= 2) continue;
      nguonTheoDich.set(item.nhom4Dich, []);
      if (item.daCoTrongGio) maDichDaCo.push(item.nhom4Dich);
      else maDichMoi.push(item.nhom4Dich);
    }
    const dsGoc = nguonTheoDich.get(item.nhom4Dich);
    if (!dsGoc.includes(item.ma4Goc)) dsGoc.push(item.ma4Goc);
  }

  for (const ma4 of maDichDaCo) {
    const muc = hoSoTheoMa.get(ma4);
    if (!muc) continue;
    if (!muc.kenhTimThay.includes(KENH_TIM_UNG_VIEN.K_LOAI_TRU_DO_THI)) {
      muc.kenhTimThay.push(KENH_TIM_UNG_VIEN.K_LOAI_TRU_DO_THI);
    }
    for (const ma4Goc of nguonTheoDich.get(ma4) || []) {
      if (!muc.laDichLoaiTruTu.includes(ma4Goc)) muc.laDichLoaiTruTu.push(ma4Goc);
    }
  }

  ghiNhanKenh(hoSoTheoMa, maDichMoi, KENH_TIM_UNG_VIEN.K_LOAI_TRU_DO_THI, (muc) => {
    for (const ma4Goc of nguonTheoDich.get(muc.ma4) || []) {
      if (!muc.laDichLoaiTruTu.includes(ma4Goc)) muc.laDichLoaiTruTu.push(ma4Goc);
    }
  }, { buHang: 4 });
  return [...maDichDaCo, ...maDichMoi];
}

/**
 * Hợp nhất 7 kênh tất định và Cầu nối Loại trừ Đồ thị ở bậc Nhóm 4 số (ADR-0016).
 */
/**
 * Nguồn phễu ngoài (#3122, ADR-0022): khi được cắm, thứ tự ứng viên 4 số lấy từ nguồn này thay cho 7 kênh nạp toàn biểu
 * (vd phễu liên kết của 5 Đạo Cloudflare: Đạo 1 + Đạo 2 + Đạo 3). Mặc định KHÔNG cắm: hành vi như cũ. Đường khách không cắm;
 * chỉ thước đo (`scripts/do-hoi-thoai.mjs --pheu-5-dao`) và Worker Cửa sau này cắm.
 * Hàm nguồn: async ({ truyVan, ketQuaCongB0, gioiHanNhom }) => mảng mã 4 số theo thứ tự (rỗng = không có ứng viên).
 */
let NGUON_PHEU_NGOAI = null;
function datNguonPheuNgoai(fn) {
  NGUON_PHEU_NGOAI = typeof fn === 'function' ? fn : null;
}

async function chayNguonPheuNgoai(q, ketQuaCongB0, gioiHanNhom) {
  const tran = Number.isFinite(Number(gioiHanNhom)) && Number(gioiHanNhom) > 0 ? Math.floor(Number(gioiHanNhom)) : 18;
  const ra = await NGUON_PHEU_NGOAI({ truyVan: q, ketQuaCongB0: ketQuaCongB0 || null, gioiHanNhom: tran });
  const ds = [...new Set((Array.isArray(ra) ? ra : []).map((m) => String(m)).filter((m) => /^\d{4}$/.test(m)))];
  const tatCa = ds.map((ma4, i) => ({
    ma4,
    tenNhom: chu(`bieu:${ma4}`) || null,
    diemUuTien: ds.length - i,
    hangTotNhat: i + 1,
    kenhTimThay: ['PHEU_NGOAI'],
    laDichLoaiTruTu: false,
  }));
  const ungVien4So = tatCa.slice(0, tran);
  return {
    dungTaiBuoc0: false,
    ungVien4So,
    kenhDaChay: ['PHEU_NGOAI'],
    thongKe: { tongNhom: ungVien4So.length, tongTruocGioiHan: tatCa.length, soHatGiongLoaiTru: 0, soDichLoaiTru: 0, theoKenh: { PHEU_NGOAI: ungVien4So.length } },
  };
}

async function hopNhatUngVien4So({
  truyVan,
  ketQuaCongB0,
  gioiHanNhom = 18,
  ketQuaCuaASan = null,
  timTriThucFn = null,
  boKenh = [],
  kenhBoSung = null,
  boKhuonMau = false,
} = {}) {
  const goiTimTriThuc = typeof timTriThucFn === 'function' ? timTriThucFn : timTriThuc;
  // boKenh: tên kênh không chạy trong lượt này. Dùng khi ĐO trên chính kho thông báo phân loại (bỏ K_TIEN_LE kẻo phễu tìm lại
  // đúng thông báo đang thử). Mặc định rỗng: không đổi hành vi.
  const kenhBiBo = new Set(Array.isArray(boKenh) ? boKenh : []);
  if (ketQuaCongB0 && (ketQuaCongB0.tranBacChoPhep === 0 || ketQuaCongB0.choPhepTimUngVien === false)) {
    return {
      dungTaiBuoc0: true,
      ungVien4So: [],
      kenhDaChay: [],
      thongKe: { tongNhom: 0 },
    };
  }

  const qTho = String(truyVan || ketQuaCongB0?.cauTruyVanCuaA || '').normalize('NFC').trim();
  const q = boKhuonMau ? xoaKhuonMauHanhChinh(qTho) : qTho;
  if (q.length < 2) {
    return {
      dungTaiBuoc0: false,
      ungVien4So: [],
      kenhDaChay: [],
      thongKe: { tongNhom: 0 },
    };
  }

  if (NGUON_PHEU_NGOAI) return chayNguonPheuNgoai(q, ketQuaCongB0, gioiHanNhom);

  const cauATho = ketQuaCongB0?.cauTruyVanCuaA || '';
  const cauA = cauATho && boKhuonMau ? xoaKhuonMauHanhChinh(cauATho) : cauATho;
  const choPhepChuong98 = userAskedForChapter98(q);
  const cumPhu = rutCumPhu(q, cauA ? { cauTruyVanCuaA: cauA } : ketQuaCongB0);
  const kenhDaChay = [];
  const loiKenh = [];
  const ketQuaTheoKenh = new Map();
  const hoSoTheoMa = new Map();

  let cauLuatTho = [];
  const dsCauLuat = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_CAU_LUAT, () => {
    cauLuatTho = timCau(q, { gioiHan: 8, cumCon: true }) || [];
    return chuanHoaMa4(
      cauLuatTho.map((r) => rutMa4TuId(r.id) || rutMa4TuId(r.nut)),
      choPhepChuong98,
    );
  }, kenhDaChay, loiKenh) || [];
  ketQuaTheoKenh.set(KENH_TIM_UNG_VIEN.K_CAU_LUAT, dsCauLuat);
  ghiNhanKenh(hoSoTheoMa, dsCauLuat, KENH_TIM_UNG_VIEN.K_CAU_LUAT);

  const dsBieuThue = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_BIEU_THUE, () => {
    const kqChinh = searchCandidates(q, { topCandidates: 8 }) || [];
    const kqPhu = cauA && cauA !== q
      ? (searchCandidates(cauA, { topCandidates: 8 }) || [])
      : [];
    return chuanHoaMa4(
      [...kqChinh, ...kqPhu].map((r) => rutMa4TuHs(r.hsCode)),
      choPhepChuong98,
    );
  }, kenhDaChay, loiKenh) || [];
  ketQuaTheoKenh.set(KENH_TIM_UNG_VIEN.K_BIEU_THUE, dsBieuThue);
  ghiNhanKenh(hoSoTheoMa, dsBieuThue, KENH_TIM_UNG_VIEN.K_BIEU_THUE);

  const dsThucThe = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_THUC_THE, async () => {
    const coTruyVanTrucTiep = Boolean(String(truyVan || '').normalize('NFC').trim());
    const kqChinh = (ketQuaCuaASan && coTruyVanTrucTiep)
      ? ketQuaCuaASan
      : await goiTimTriThuc(q, { gioiHan: 5 });
    const tapKq = [kqChinh];
    for (const qPhu of cumPhu) tapKq.push(await goiTimTriThuc(qPhu, { gioiHan: 5 }));
    const tho = [];
    for (const r of tapKq) {
      if (!r) continue;
      if (r.ketLuan?.ma) tho.push(rutMa4TuHs(r.ketLuan.ma));
      for (const e of r.thucThe || []) {
        if (e.chot?.ma) tho.push(rutMa4TuHs(e.chot.ma));
        for (const t of e.thuoc || []) tho.push(rutMa4TuId(t.nut));
      }
    }
    for (const c of (kqChinh?.cau || []).slice(0, 5)) {
      tho.push(rutMa4TuId(c.id) || rutMa4TuId(c.nut));
    }
    return chuanHoaMa4(tho, choPhepChuong98);
  }, kenhDaChay, loiKenh) || [];
  ketQuaTheoKenh.set(KENH_TIM_UNG_VIEN.K_THUC_THE, dsThucThe);
  ghiNhanKenh(hoSoTheoMa, dsThucThe, KENH_TIM_UNG_VIEN.K_THUC_THE);

  const dsThuongMai = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_THUONG_MAI, () => {
    const hints = tradeClassifyHints(q) || {};
    const thuTuTinCay = { high: 0, medium: 1, low: 2 };
    const maUuTien = [...(hints.preferCodes || [])]
      .sort((a, b) => (thuTuTinCay[a.confidence] ?? 3) - (thuTuTinCay[b.confidence] ?? 3))
      .map((c) => rutMa4TuHs(c.hs));
    const maNhom = (hints.preferHeadings || []).map((h) => rutMa4TuHs(h));
    const maMatch = (hints.matches || []).flatMap((m) => (m.candidates || []).map((c) => rutMa4TuHs(c.hsCode || c.hs)));
    return chuanHoaMa4([...maUuTien, ...maNhom, ...maMatch], choPhepChuong98);
  }, kenhDaChay, loiKenh) || [];
  ketQuaTheoKenh.set(KENH_TIM_UNG_VIEN.K_THUONG_MAI, dsThuongMai);
  ghiNhanKenh(hoSoTheoMa, dsThuongMai, KENH_TIM_UNG_VIEN.K_THUONG_MAI);

  const dsTienLe = kenhBiBo.has(KENH_TIM_UNG_VIEN.K_TIEN_LE) ? [] : (await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_TIEN_LE, () => {
    const kq = searchPrecedents(q, { topK: 5, minSimilarity: 0.2 }) || [];
    return chuanHoaMa4(kq.map((r) => rutMa4TuHs(r.finalHsCode || r.precedent?.outcomeHs)), choPhepChuong98);
  }, kenhDaChay, loiKenh) || []);
  ketQuaTheoKenh.set(KENH_TIM_UNG_VIEN.K_TIEN_LE, dsTienLe);
  ghiNhanKenh(hoSoTheoMa, dsTienLe, KENH_TIM_UNG_VIEN.K_TIEN_LE);

  const dsDeNham = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_DE_NHAM, () => {
    const hits = matchByText(q) || [];
    const tho = [];
    for (const h of hits) {
      const e = h.entry || {};
      for (const ma of e._correct || e.correctHs || []) tho.push(rutMa4TuHs(ma));
      for (const ma of e._declared || e.declaredHs || []) tho.push(rutMa4TuHs(ma));
    }
    return chuanHoaMa4(tho, choPhepChuong98);
  }, kenhDaChay, loiKenh) || [];
  ketQuaTheoKenh.set(KENH_TIM_UNG_VIEN.K_DE_NHAM, dsDeNham);
  ghiNhanKenh(hoSoTheoMa, dsDeNham, KENH_TIM_UNG_VIEN.K_DE_NHAM);

  const dsLienTuong = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_LIEN_TUONG, () => {
    const trucTiep = lienTuongTuCum(q, { top: 6, chiBieu: true }) || [];
    let maTrucTiep = chuanHoaMa4(trucTiep.map((r) => rutMa4TuId(r.id)), choPhepChuong98);
    if (maTrucTiep.length < 3 && cauLuatTho.length > 0) {
      const hat = [...new Set(cauLuatTho.map((c) => c.nut).filter(Boolean))];
      if (hat.length) {
        try {
          const boSung = lienTuong(hat, { top: 12, chiBieu: true }) || [];
          maTrucTiep = chuanHoaMa4(
            [...maTrucTiep, ...boSung.map((r) => rutMa4TuId(r.id))],
            choPhepChuong98,
          ).slice(0, 6);
        } catch {
          // Bỏ qua nếu nút không có trong đồ thị liên tưởng
        }
      }
    }
    return maTrucTiep;
  }, kenhDaChay, loiKenh) || [];
  ketQuaTheoKenh.set(KENH_TIM_UNG_VIEN.K_LIEN_TUONG, dsLienTuong);
  ghiNhanKenh(hoSoTheoMa, dsLienTuong, KENH_TIM_UNG_VIEN.K_LIEN_TUONG);

  const dsKenhBoSung = [];
  const trongSoBoSung = {};
  if (Array.isArray(kenhBoSung)) {
    for (const kb of kenhBoSung) {
      if (!kb || !kb.ten || !Array.isArray(kb.dsMa4) || !kb.dsMa4.length) continue;
      const tenKenh = String(kb.ten);
      const trongSo = Number.isFinite(Number(kb.trongSo)) ? Number(kb.trongSo) : TRONG_SO_KENH[KENH_TIM_UNG_VIEN.K_CAU_LUAT];
      const dsKb = chuanHoaMa4(kb.dsMa4, choPhepChuong98);
      if (!dsKb.length) continue;
      trongSoBoSung[tenKenh] = trongSo;
      dsKenhBoSung.push(tenKenh);
      kenhDaChay.push(tenKenh);
      ketQuaTheoKenh.set(tenKenh, dsKb);
      ghiNhanKenh(hoSoTheoMa, dsKb, tenKenh);
    }
  }
  const trongSoMap = dsKenhBoSung.length ? trongSoBoSung : null;

  const hatGiong = chonHatGiongLoaiTru(ketQuaTheoKenh, hoSoTheoMa, dsKenhBoSung, trongSoMap);
  const tapTuTruyVan = new Set(tachTuCoNghia(q));
  const dsDichLoaiTru = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_LOAI_TRU_DO_THI, () => (
    chayCauNoiLoaiTruDoThi({
      hatGiong,
      cauLuatDaKhop: cauLuatTho,
      hoSoTheoMa,
      tapTuTruyVan,
      choPhepChuong98,
    })
  ), kenhDaChay, loiKenh) || [];

  const tran = Number.isFinite(Number(gioiHanNhom)) && Number(gioiHanNhom) > 0
    ? Math.floor(Number(gioiHanNhom))
    : 18;

  const tatCa = [...hoSoTheoMa.values()]
    .map((m) => ({
      ma4: m.ma4,
      tenNhom: m.tenNhom,
      diemUuTien: tinhDiemMuc(m, trongSoMap),
      hangTotNhat: m.hangTotNhat,
      kenhTimThay: m.kenhTimThay,
      laDichLoaiTruTu: m.laDichLoaiTruTu,
    }))
    .sort((a, b) => (b.diemUuTien - a.diemUuTien) || (a.hangTotNhat - b.hangTotNhat) || a.ma4.localeCompare(b.ma4));

  const ungVien4So = tatCa.slice(0, tran);

  return {
    dungTaiBuoc0: false,
    ungVien4So,
    kenhDaChay,
    thongKe: {
      tongNhom: ungVien4So.length,
      tongTruocGioiHan: tatCa.length,
      soHatGiongLoaiTru: hatGiong.length,
      soDichLoaiTru: dsDichLoaiTru.length,
      theoKenh: Object.fromEntries(
        [...ketQuaTheoKenh.entries()].map(([k, v]) => [k, v.length]),
      ),
      ...(loiKenh.length ? { loiKenh } : {}),
    },
  };
}

/**
 * Làm ấm toàn bộ chỉ mục và bộ nhớ đệm của 7 kênh Phễu + Cầu nối Loại trừ Đồ thị trong bộ nhớ
 * (0 ghi đĩa, 0 gọi mạng, 0 gọi LLM) để lượt chạy bóng đầu tiên không phải gánh chi phí nạp lạnh.
 */
async function lamNongPheu7Kenh() {
  chiMucLoaiSang();
  await hopNhatUngVien4So({
    truyVan: 'vỏ nhựa hộp đựng linh kiện điện tử',
    gioiHanNhom: 8,
  });
  return true;
}

module.exports = {
  datNguonPheuNgoai,
  hopNhatUngVien4So,
  lamNongPheu7Kenh,
  KENH_TIM_UNG_VIEN,
};
