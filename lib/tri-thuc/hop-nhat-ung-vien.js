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
let CHI_MUC_LOAI_SANG = null;

function chiMucLoaiSang() {
  if (CHI_MUC_LOAI_SANG) return CHI_MUC_LOAI_SANG;
  const theoNut = new Map();
  const theoCau = new Map();
  for (const e of napNghiaCanh(GOC_LUAT).canh) {
    if (e.trangThai !== 'KHOP' || e.loai !== 'LOAI_SANG') continue;
    if (!/^bieu:\d{4}/.test(String(e.den || ''))) continue;
    const nut = String(e.tu || '').split('#')[0];
    if (!theoCau.has(e.tu)) theoCau.set(e.tu, []);
    theoCau.get(e.tu).push(e);
    if (!theoNut.has(nut)) theoNut.set(nut, []);
    theoNut.get(nut).push(e);
  }
  CHI_MUC_LOAI_SANG = { theoNut, theoCau };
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

function ma4HopLe(ma4, choPhepChuong98) {
  if (!ma4 || !/^\d{4}$/.test(ma4)) return false;
  if (!choPhepChuong98 && ma4.startsWith('98')) return false;
  return Boolean(thongTinNutBieu(ma4));
}

function tachTuCoNghia(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 2 && !TU_DUNG_LOAI_TRU.has(t));
}

function soTuTrung(tapA, vanBanB) {
  if (!tapA.size || !vanBanB) return 0;
  const tapB = new Set(tachTuCoNghia(vanBanB));
  let dem = 0;
  for (const t of tapA) {
    if (tapB.has(t)) dem += 1;
  }
  return dem;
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
        tenNhom: chu(`bieu:${ma4}`) || null,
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

function tinhDiemMuc(muc) {
  let diemKenh = 0;
  for (const [kenh, hang] of muc.hangTheoKenh.entries()) {
    const trongSo = TRONG_SO_KENH[kenh] || 12;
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

function chonHatGiongLoaiTru(ketQuaTheoKenh, hoSoTheoMa) {
  const hatGiong = new Set();
  for (const kenh of NAM_KENH_DAU) {
    const ds = ketQuaTheoKenh.get(kenh) || [];
    for (const ma4 of ds.slice(0, 3)) hatGiong.add(ma4);
  }
  const xepHangTam = [...hoSoTheoMa.values()]
    .map((m) => ({ ma4: m.ma4, diem: tinhDiemMuc(m), hang: m.hangTotNhat }))
    .sort((a, b) => (b.diem - a.diem) || (a.hang - b.hang) || a.ma4.localeCompare(b.ma4));
  for (const m of xepHangTam.slice(0, 4)) hatGiong.add(m.ma4);
  return [...hatGiong];
}

function chayCauNoiLoaiTruDoThi({ hatGiong, cauLuatDaKhop, hoSoTheoMa, tapTuTruyVan, choPhepChuong98 }) {
  const { theoNut, theoCau } = chiMucLoaiSang();
  const nguongTrung = tapTuTruyVan.size <= 3 ? 1 : 2;
  const danhSachThem = [];
  const capDaGhi = new Set();
  const cauKhopId = new Set((cauLuatDaKhop || []).map((c) => c.id));

  const xetDich = (ma4Goc, denId, vanBanDieuKien, daKhopTrucTiep, soDichCungCau = 1) => {
    const nhom4Dich = rutMa4TuId(denId);
    if (!ma4HopLe(nhom4Dich, choPhepChuong98) || nhom4Dich === ma4Goc) return;
    const daCoTrongGio = hoSoTheoMa.has(nhom4Dich);
    const trungCau = vanBanDieuKien ? soTuTrung(tapTuTruyVan, vanBanDieuKien) >= nguongTrung : false;
    const trungTenDich = soTuTrung(tapTuTruyVan, chu(`bieu:${nhom4Dich}`) || '') >= nguongTrung;
    const laCauChuyenHuong = daKhopTrucTiep || (trungCau && trungTenDich && soDichCungCau <= 4);
    if (!daCoTrongGio && !laCauChuyenHuong) return;
    const khoa = `${ma4Goc}->${nhom4Dich}`;
    if (capDaGhi.has(khoa)) return;
    capDaGhi.add(khoa);
    danhSachThem.push({
      ma4Goc,
      nhom4Dich,
      daCoTrongGio,
      uuTien: daCoTrongGio ? 1 : (daKhopTrucTiep ? 2 : 3),
    });
  };

  for (const ma4Goc of hatGiong) {
    for (const r of loaiTruRa(ma4Goc)) {
      const vanBan = chu(r.id) || '';
      const daKhop = cauKhopId.has(r.id);
      const dsDen = r.den || [];
      for (const denId of dsDen) {
        xetDich(ma4Goc, denId, vanBan, daKhop, dsDen.length);
      }
    }
    for (const nut of loaiTruNhom(ma4Goc)) {
      const vanBanNut = chu(nut) || '';
      const dsCanh = theoNut.get(nut) || [];
      for (const e of dsCanh) {
        const daKhop = cauKhopId.has(e.tu);
        const vanBan = [vanBanNut, e.dieuKien || ''].join(' ');
        xetDich(ma4Goc, e.den, vanBan, daKhop, dsCanh.length);
      }
    }
  }

  for (const c of cauLuatDaKhop || []) {
    const ma4Goc = rutMa4TuId(c.id) || rutMa4TuId(c.nut);
    if (!ma4HopLe(ma4Goc, choPhepChuong98)) continue;
    const dsCanh = theoCau.get(c.id) || [];
    for (const e of dsCanh) {
      xetDich(ma4Goc, e.den, e.dieuKien || c.chu || '', true, dsCanh.length);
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
async function hopNhatUngVien4So({
  truyVan,
  ketQuaCongB0,
  gioiHanNhom = 18,
  ketQuaCuaASan = null,
  timTriThucFn = null,
} = {}) {
  const goiTimTriThuc = typeof timTriThucFn === 'function' ? timTriThucFn : timTriThuc;
  if (ketQuaCongB0 && (ketQuaCongB0.tranBacChoPhep === 0 || ketQuaCongB0.choPhepTimUngVien === false)) {
    return {
      dungTaiBuoc0: true,
      ungVien4So: [],
      kenhDaChay: [],
      thongKe: { tongNhom: 0 },
    };
  }

  const q = String(truyVan || ketQuaCongB0?.cauTruyVanCuaA || '').normalize('NFC').trim();
  if (q.length < 2) {
    return {
      dungTaiBuoc0: false,
      ungVien4So: [],
      kenhDaChay: [],
      thongKe: { tongNhom: 0 },
    };
  }

  const choPhepChuong98 = userAskedForChapter98(q);
  const cumPhu = rutCumPhu(q, ketQuaCongB0);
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
    const kqPhu = ketQuaCongB0?.cauTruyVanCuaA && ketQuaCongB0.cauTruyVanCuaA !== q
      ? (searchCandidates(ketQuaCongB0.cauTruyVanCuaA, { topCandidates: 8 }) || [])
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

  const dsTienLe = await chayKenhAnToan(KENH_TIM_UNG_VIEN.K_TIEN_LE, () => {
    const kq = searchPrecedents(q, { topK: 5, minSimilarity: 0.2 }) || [];
    return chuanHoaMa4(kq.map((r) => rutMa4TuHs(r.finalHsCode || r.precedent?.outcomeHs)), choPhepChuong98);
  }, kenhDaChay, loiKenh) || [];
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

  const hatGiong = chonHatGiongLoaiTru(ketQuaTheoKenh, hoSoTheoMa);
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
      diemUuTien: tinhDiemMuc(m),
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
  hopNhatUngVien4So,
  lamNongPheu7Kenh,
  KENH_TIM_UNG_VIEN,
};
