#!/usr/bin/env node
// scripts/do-hoi-thoai.mjs — Thước đo hội thoại nhiều lượt với khách giả lập (docs/van-hanh/thuoc-do-hoi-thoai.md, ADR-0018).
// Đo: IM_LANG (sàn an toàn), TIEN_TRI (trần chất lượng máy hỏi), MO_HINH:<tên> (so từng câu với TIEN_TRI).
// Tuỳ chọn --cho-nhom-dung (#3017): nạp sẵn nhóm 4 số đúng (đường T2 bộ đi bậc) để đo chặng 4 số -> 8 số không LLM.
// Chỉ đọc, không ghi vào data/ thật. Không dùng ký tự phần trăm ASCII.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { xacDinhEndpointGpu } from './chuan-viec-gpu-131.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { moSoCa, nhanTraLoi, kiemBangChung } = require('../lib/tri-thuc/hoi-thoai');
const { chayMotLuotHoiThoai, cungNhanhMa } = require('../lib/tri-thuc/noi-hoi-thoai-bo-di-bac');
const { chayMotLuotGhepChuoi, chuCuaKhach } = require('../lib/tri-thuc/ghep-chuoi');
const { docDuKienTuSoCa } = require('../lib/tri-thuc/noi-ghep-chuoi');
const { taoNguoiTraLoiGiaLap, traLoiTienTri, khopMaTrongGiu, NGUOI_GIA_LAP } = require('../lib/tri-thuc/khach-gia-lap');
const { phanLoaiKho, nuaCuaSo, chuanSoThongBao, timDanNuaThu } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { datBoLocKhoTienLe } = require('../lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js');
const { datBoLocCapDeNham } = require('../lib/confusion-pairs');
const { datBoLocTuDienThuongMai } = require('../lib/trade-synonyms');
const { datBoLocLuatQuyetDinh } = require('../lib/decision-tables');
const { datBoLocLuatBangQuyetDinh } = require('../lib/tri-thuc/dau-doc-cau-hoi/bang-quyet-dinh');
const { dataReadPath } = require('../lib/data-paths');
const { hopNhatUngVien4So, datNguonPheuNgoai } = require('../lib/tri-thuc/hop-nhat-ung-vien');
const { taoNguonPheu5DaoCucBo } = require('../lib/cloudflare/nam-dao-cf');
const { datNguonChu, chu: chuLuat } = require('../lib/tri-thuc/ghim-toa-do');
const { dungHoSoChu, datNguonHoSoChu } = require('../lib/tri-thuc/ho-so-chu');
const { dongGoiHoSoChuCf, taoHoSoChuTuGoi } = require('../lib/cloudflare/ho-so-chu-cf');
const { datTheoDoiTep, datNguonTep } = require('../lib/kho-tep');
const { taoBoDemNapTruoc, taoNguonLatNhom, dongGoiTepNao, taoNguonTuGoiTepNao } = require('../lib/cloudflare/kho-tep-cf');
const { nhomLienQuanSoTay } = require('../lib/so-tay-gates');
const { lamNongBoDiBac } = require('../lib/tri-thuc/bo-di-bac');
const { chuanMaBieu, danhSachNutBieu, laConChauBieu, thongTinNutBieu } = require('../lib/tri-thuc/bac-bieu');
const { nutTuKhoaChonDuoi, chuanTranGopBacCay } = require('../lib/tri-thuc/bo-di-bac/cay-va-vet');
const { hopNhatCauHoi, apDungTraLoi, cauTachDuoc } = require('../lib/tri-thuc/cua-cau-hoi');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');
const { xoaKhuonMauHanhChinh } = require('../lib/tri-thuc/bo-khuon-mau');
const { userAskedForChapter98 } = require('../lib/chapter98');
import {
  goiYNhomNhungSach,
  tronXenKeThuTuDoc,
  boSungSauTop5,
  lamAmQueryNhung,
} from './chi-muc-nhung-nhom-luat.mjs';

const K_NHUNG_TEN = 'K_NHUNG';
const TRONG_SO_K_CAU_LUAT = 16;

export function phanTichTranLuot(raw) {
  if (raw == null || raw === false || raw === '') return null;
  const n = Number(String(raw).trim());
  if (!Number.isInteger(n) || n < 1 || n > 20) {
    throw new Error(`--tran-luot khong hop le: "${raw}". Dung so nguyen 1..20`);
  }
  return n;
}

export function phanTichTranLuotRieng(raw) {
  if (raw == null || raw === false || raw === '') return null;
  if (typeof raw === 'object' && Number.isInteger(raw.dau) && Number.isInteger(raw.cay)) {
    if (raw.dau < 1 || raw.dau > 10 || raw.cay < 1 || raw.cay > 10) {
      throw new Error(`--tran-luot-rieng khong hop le: ${JSON.stringify(raw)}`);
    }
    return { dau: raw.dau, cay: raw.cay };
  }
  const m = /^(\d+):(\d+)$/.exec(String(raw).trim());
  if (!m) throw new Error(`--tran-luot-rieng khong hop le: "${raw}". Dung dang <dau>:<cay>, vi du 2:3`);
  const dau = Number(m[1]);
  const cay = Number(m[2]);
  if (!Number.isInteger(dau) || dau < 1 || dau > 10 || !Number.isInteger(cay) || cay < 1 || cay > 10) {
    throw new Error(`--tran-luot-rieng khong hop le: "${raw}". Hai so phai trong 1..10`);
  }
  return { dau, cay };
}

const NGUON_S8_PHAN_LOAI = new Set([
  'SO_TAY',
  'SOI_TRUC',
  'LOP_DI_BANG',
  'BAN_DO_4SO',
  'SO_TAY_BAC_SAU',
  'RANH_GIOI_PN6',
  'BANG_QUYET_DINH',
]);

function phanLoaiLuotHoi(cauHoi = []) {
  const ds = Array.isArray(cauHoi) ? cauHoi : [];
  if (ds.some((c) => c && (c.nguon === 'BUOC_0_CAU_MO' || c.cauMo === true))) return 'cauMo';
  if (ds.some((c) => c && (c.nguon === 'NHAN_DANG_NHOM' || String(c.khoa || '').startsWith('nhanDangNhom:')))) return 'nhanDang';
  if (ds.some((c) => c && String(c.khoa || '').startsWith('chon_duoi_bieu_'))) return 'cayBieu';
  if (ds.some((c) => c && NGUON_S8_PHAN_LOAI.has(c.nguon))) return 's8Bac4';
  return 'khac';
}

export function phanTichCauTimDai(raw) {
  if (raw == null || raw === false || raw === '') return false;
  if (raw === true || raw === '1' || String(raw).trim().toLowerCase() === 'true') return 'mo-rong';
  const s = String(raw).trim().toLowerCase();
  if (s === 'mo-rong' || s === 'tach-ve') return s;
  const n = Number(s);
  if (Number.isFinite(n) && n > 120) return Math.floor(n);
  throw new Error(`--cau-tim-dai khong hop le: "${raw}". Dung: mo-rong | tach-ve | so > 120`);
}

export function phanTichKenhNhung(raw) {
  if (raw == null || raw === '' || raw === false) return null;
  if (typeof raw === 'object') {
    const cach = String(raw.cach || '').trim();
    const k = Number(raw.k);
    if (!['xen-ke', 'bo-sung', 'cong-diem'].includes(cach) || !Number.isFinite(k) || k < 1 || k > 40) {
      throw new Error(`--kenh-nhung khong hop le: ${JSON.stringify(raw)}`);
    }
    return { cach, k: Math.floor(k) };
  }
  const s = String(raw).trim().toLowerCase();
  const [cachRaw, kRaw] = s.split(':');
  const mapCach = { 'xen-ke': 'xen-ke', a: 'xen-ke', 'bo-sung': 'bo-sung', b: 'bo-sung', 'cong-diem': 'cong-diem', c: 'cong-diem' };
  const cach = mapCach[cachRaw];
  const k = kRaw == null || kRaw === '' ? 5 : Number(kRaw);
  if (!cach || !Number.isFinite(k) || k < 1 || k > 40) {
    throw new Error(`--kenh-nhung khong hop le: "${raw}". Dung: xen-ke:<k> | bo-sung:<k> | cong-diem:<k>`);
  }
  return { cach, k: Math.floor(k) };
}

function tinhTrungViSo(dsSo) {
  if (!Array.isArray(dsSo) || !dsSo.length) return null;
  const s = [...dsSo].sort((a, b) => a - b);
  const g = Math.floor(s.length / 2);
  if (s.length - 2 * g === 1) return s[g];
  return (s[g - 1] + s[g]) / 2;
}

function tinhPhanViSo(dsSo, tuPhan) {
  if (!Array.isArray(dsSo) || !dsSo.length) return null;
  const s = [...dsSo].sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(s.length - 1, Math.floor((s.length - 1) * tuPhan)));
  return s[idx];
}

const boTd = (ma) => String(ma || '').replace(/:td\d+/g, '');

export const CHUONG_CO_LOP_DI_BANG = new Set(['39', '40', '73', '83', '84', '85', '90', '94', '95', '96']);

const DAU_DOC_S8_GOP = new Set(['SO_TAY_BAC_SAU', 'RANH_GIOI_PN6', 'BANG_QUYET_DINH', 'LOP_DI_BANG']);
const DAU_DOC_S8_DON_LE = [
  'SO_TAY_BAC_SAU',
  'RANH_GIOI_PN6',
  'BANG_QUYET_DINH',
  'LOP_DI_BANG',
  'SO_TAY',
  'SOI_TRUC',
  'BAN_DO_4SO',
];
const TRAN_VONG_S8 = 64;
const DAI_MO_TA_S8_TOI_DA = 4000;

function dungBangLa8TheoNhom4() {
  const bang = new Map();
  for (const id of danhSachNutBieu()) {
    const ma = chuanMaBieu(id);
    if (!ma || !/^\d{8}$/.test(ma)) continue;
    const nhom4 = ma.slice(0, 4);
    let ds = bang.get(nhom4);
    if (!ds) {
      ds = [];
      bang.set(nhom4, ds);
    }
    ds.push(ma);
  }
  return bang;
}

function moRongLa8TuConSong(conSongRaw, nhom4, bangLa8) {
  const goc = (Array.isArray(conSongRaw) ? conSongRaw : [])
    .map((x) => chuanMaBieu(x))
    .filter(Boolean);
  if (!goc.length || !nhom4) return [];
  const dsLa8 = bangLa8.get(String(nhom4).slice(0, 4)) || [];
  return dsLa8.filter((la) => goc.some((g) => (
    g === la
    || laConChauBieu(`bieu:${g}`, `bieu:${la}`)
    || (!g.includes(':') && la.startsWith(g))
  )));
}

function demUngVienLa8ConSong(conSongRaw, nhom4Hints = [], bangLa8 = null) {
  const goc = (Array.isArray(conSongRaw) ? conSongRaw : [])
    .map((x) => chuanMaBieu(x))
    .filter(Boolean);
  if (!goc.length || !bangLa8) return goc.length;
  const tapNhom4 = new Set();
  for (const h of nhom4Hints) {
    const s = String(h || '').slice(0, 4);
    if (/^\d{4}$/.test(s)) tapNhom4.add(s);
  }
  for (const g of goc) {
    const m = boTd(g);
    if (m.length >= 4 && /^\d{4}/.test(m)) tapNhom4.add(m.slice(0, 4));
  }
  const laSet = new Set();
  for (const h4 of tapNhom4) {
    for (const la of moRongLa8TuConSong(goc, h4, bangLa8)) laSet.add(la);
  }
  return laSet.size;
}

function rutThongTinDungSau(soCa, kqBoDiBacCuoi) {
  const vet = Array.isArray(soCa?.vet) ? soCa.vet : [];
  const buoc4 = vet.find((v) => v && v.bac === 4 && /^bieu:\d{4}$/.test(String(v.chon || '')));
  const nhom4Vet = buoc4 ? String(buoc4.chon).slice(5, 9) : null;
  const nutVetCuoi = vet.length ? vet[vet.length - 1]?.chon : null;
  const nutDungCuoi = kqBoDiBacCuoi?.nutHienTai || nutVetCuoi || null;
  let pn6NoiDung = null;
  for (const raw of [...vet.slice().reverse().map((v) => v?.chon), nutDungCuoi]) {
    const ma = boTd(chuanMaBieu(raw));
    if (ma && ma.length >= 6) {
      pn6NoiDung = ma.slice(0, 6);
      break;
    }
  }
  if (!pn6NoiDung && nhom4Vet) {
    const conSong = Array.isArray(soCa?.ungVien?.conSong) ? soCa.ungVien.conSong : [];
    const pn6s = [...new Set(
      conSong.map((m) => boTd(chuanMaBieu(m))).filter((m) => m && m.length >= 6).map((m) => m.slice(0, 6)),
    )];
    if (pn6s.length === 1) pn6NoiDung = pn6s[0];
  }
  return {
    nhom4NoiDung: nhom4Vet || (soCa?.ghepChuoi?.nhom4 ? String(soCa.ghepChuoi.nhom4).slice(0, 4) : null),
    pn6NoiDung,
    nutDungCuoi,
  };
}

function rutMoTaKhach(soCa) {
  const ds = (Array.isArray(soCa?.vanBanKhach) ? soCa.vanBanKhach : [])
    .filter((v) => v && !(Array.isArray(v.traLoiCho) && v.traLoiCho.length))
    .map((v) => String(v.chu || '').trim())
    .filter(Boolean);
  const tat = ds.join(' ; ');
  if (tat.length <= DAI_MO_TA_S8_TOI_DA) return tat;
  const nua = Math.floor(DAI_MO_TA_S8_TOI_DA / 2);
  return `${tat.slice(0, nua - 3)} ; ${tat.slice(tat.length - nua)}`;
}

function taoOThongKeCauS8() {
  return {
    soCaDungHetCau: 0,
    soCaCoCauS8: 0,
    soCaKhongCoCauS8: 0,
    theoDauDocGop: {
      SO_TAY_BAC_SAU: 0,
      RANH_GIOI_PN6: 0,
      BANG_QUYET_DINH: 0,
      LOP_DI_BANG: 0,
      khac: 0,
    },
    theoDauDocDaHoi: {
      SO_TAY_BAC_SAU: 0,
      RANH_GIOI_PN6: 0,
      BANG_QUYET_DINH: 0,
      LOP_DI_BANG: 0,
      khac: 0,
    },
    theoDauDocDonLe: {
      SO_TAY_BAC_SAU: 0,
      RANH_GIOI_PN6: 0,
      BANG_QUYET_DINH: 0,
      LOP_DI_BANG: 0,
      SO_TAY: 0,
      SOI_TRUC: 0,
      BAN_DO_4SO: 0,
    },
    toiDung6So: 0,
    toiDung6SoTruocS8: 0,
    goMoiLen6So: 0,
    chiDung6So: 0,
    toiDung8So: 0,
    toiSai8So: 0,
    soCaGiuMaDung: 0,
    maDungBiLoai: 0,
    maDungMatTruocS8: 0,
    maDungBiS8Loai: 0,
    cauBayS8: 0,
    cauBayTrongPhamVi: 0,
    cauBayNgoaiPhamVi: 0,
    tongCauHoiS8: 0,
    phanBoCauHoiS8: { '0': 0, '1': 0, '2': 0, '3': 0, '4+': 0 },
    phanBoChiTietS8: {},
  };
}

function capNhatOThongKeCauS8(o, info) {
  o.soCaDungHetCau += 1;
  if (info.coCauS8) o.soCaCoCauS8 += 1;
  else o.soCaKhongCoCauS8 += 1;

  const gopKeys = new Set([...info.dauDocGop].map((ng) => (DAU_DOC_S8_GOP.has(ng) ? ng : 'khac')));
  for (const k of gopKeys) o.theoDauDocGop[k] += 1;

  const daHoiKeys = new Set([...info.dauDocDaHoi].map((ng) => (DAU_DOC_S8_GOP.has(ng) ? ng : 'khac')));
  for (const k of daHoiKeys) o.theoDauDocDaHoi[k] += 1;

  for (const ng of info.dauDocDonLe) {
    if (Object.prototype.hasOwnProperty.call(o.theoDauDocDonLe, ng)) {
      o.theoDauDocDonLe[ng] += 1;
    }
  }

  if (info.toiDung6So) o.toiDung6So += 1;
  if (info.toiDung6SoTruocS8) o.toiDung6SoTruocS8 += 1;
  if (info.goMoiLen6So) o.goMoiLen6So += 1;
  if (info.chiDung6So) o.chiDung6So += 1;
  if (info.toiDung8So) o.toiDung8So += 1;
  if (info.toiSai8So) o.toiSai8So += 1;

  if (info.conMaDungSauS8) {
    o.soCaGiuMaDung += 1;
  } else {
    o.maDungBiLoai += 1;
    if (!info.conMaDungTruocS8) o.maDungMatTruocS8 += 1;
    else o.maDungBiS8Loai += 1;
  }

  o.cauBayTrongPhamVi += info.cauBayTrongPhamViCa;
  o.cauBayNgoaiPhamVi += info.cauBayNgoaiPhamViCa;
  o.cauBayS8 += info.cauBayTrongPhamViCa + info.cauBayNgoaiPhamViCa;

  o.tongCauHoiS8 += info.soCauS8Ca;
  if (info.soCauS8Ca === 0) o.phanBoCauHoiS8['0'] += 1;
  else if (info.soCauS8Ca === 1) o.phanBoCauHoiS8['1'] += 1;
  else if (info.soCauS8Ca === 2) o.phanBoCauHoiS8['2'] += 1;
  else if (info.soCauS8Ca === 3) o.phanBoCauHoiS8['3'] += 1;
  else o.phanBoCauHoiS8['4+'] += 1;

  const kChiTiet = String(info.soCauS8Ca);
  o.phanBoChiTietS8[kChiTiet] = (o.phanBoChiTietS8[kChiTiet] || 0) + 1;
}

function sapXepDemKhongCoCau(map, tenKhoa) {
  return [...map.entries()]
    .map(([k, soCa]) => ({ [tenKhoa]: k, soCa }))
    .sort((a, b) => (b.soCa - a.soCa) || (a[tenKhoa] < b[tenKhoa] ? -1 : a[tenKhoa] > b[tenKhoa] ? 1 : 0));
}

export function laCauChonCayBieu(c) {
  if (!c || typeof c !== 'object') return false;
  if (c.nguon === 'CAY_BIEU') return true;
  const khoa = String(c.khoa || '');
  return khoa.startsWith('chon_duoi_bieu_') || khoa.startsWith('bieu:');
}

function nhanhConDuocGiu(la8Con, conSongRaw) {
  const goc = (Array.isArray(conSongRaw) ? conSongRaw : [])
    .map((x) => chuanMaBieu(x))
    .filter(Boolean);
  return goc.filter((g) => la8Con.some((la) => (
    g === la
    || laConChauBieu(`bieu:${g}`, `bieu:${la}`)
    || (!g.includes(':') && la.startsWith(g))
  ))).sort();
}

export function cauTachNhanhTaiNut(c, conSongLa8, conSongGoc) {
  const luaChon = Array.isArray(c?.luaChon) ? c.luaChon : [];
  if (luaChon.length < 2 || !Array.isArray(conSongGoc) || conSongGoc.length < 2) return false;
  const tapGiu = new Set();
  for (const o of luaChon) {
    const kqAp = apDungTraLoi(conSongLa8, c, o.value);
    tapGiu.add(nhanhConDuocGiu(kqAp.conSong, conSongGoc).join('|'));
  }
  return tapGiu.size >= 2;
}

function taoBoDemDauDocS8() {
  return {
    gop: {
      SO_TAY_BAC_SAU: 0,
      RANH_GIOI_PN6: 0,
      BANG_QUYET_DINH: 0,
      LOP_DI_BANG: 0,
      khac: 0,
    },
    donLe: {
      SO_TAY_BAC_SAU: 0,
      RANH_GIOI_PN6: 0,
      BANG_QUYET_DINH: 0,
      LOP_DI_BANG: 0,
      SO_TAY: 0,
      SOI_TRUC: 0,
      BAN_DO_4SO: 0,
    },
  };
}

function congTapDauDocS8(boDem, tapGop, tapDonLe) {
  for (const ng of tapGop) {
    const k = DAU_DOC_S8_GOP.has(ng) ? ng : 'khac';
    boDem.gop[k] += 1;
  }
  for (const ng of tapDonLe) {
    if (Object.prototype.hasOwnProperty.call(boDem.donLe, ng)) {
      boDem.donLe[ng] += 1;
    }
  }
}

function taoOBacCayBieuS8() {
  return {
    soLuotGap: 0,
    soLuotCoCauS8DeHon: 0,
    soLuotCoCauS8TrongCayCon: 0,
    tongCauS8DeHonTaiLuot: 0,
    soNutGap: 0,
    soNutCoCauS8DeHon: 0,
    soNutKhongCoCauS8DeHon: 0,
    soNutCoCauS8TrongCayCon: 0,
    soCaGap: 0,
    soCaCoCauS8DeHon: 0,
    soCaKhongCoCauS8DeHon: 0,
    soCaCoCauS8TrongCayCon: 0,
    theoLuot: taoBoDemDauDocS8(),
    theoNut: taoBoDemDauDocS8(),
    theoCa: taoBoDemDauDocS8(),
  };
}

function taoTrangThaiCayBieuS8() {
  return {
    nutMap: new Map(),
    bac4: taoOBacCayBieuS8(),
    bac6: taoOBacCayBieuS8(),
    tong: taoOBacCayBieuS8(),
    phanBoLuotS8DeHonMoiCa: {},
    cauBayTrongPhamVi: 0,
    cauBayNgoaiPhamVi: 0,
    cauBayS8: 0,
    maDungBiS8Loai: 0,
    mauMaDungBiLoai: [],
    soCaGiuMaDung: 0,
    mauMatMaDungImLang: [],
  };
}

function taoCaCayBieuS8() {
  return {
    gap4: false,
    gap6: false,
    deHon4: false,
    deHon6: false,
    cayCon4: false,
    cayCon6: false,
    soLuotDeHon: 0,
    nutDaGapTrongCa: new Set(),
    nutDeHonTrongCa: new Set(),
    gop4: new Set(),
    gop6: new Set(),
    gopTong: new Set(),
    donLe4: new Set(),
    donLe6: new Set(),
    donLeTong: new Set(),
    matMaDungImLang: false,
  };
}

async function theoDoiLuotCayBieuS8(tt, {
  ca,
  soCa,
  kqBoDiBacCuoi,
  cauHoi,
  nhom4ChoSan,
  bangLa8,
  traLoiFn,
  nguoi,
  caTheoDoi,
}) {
  if (!Array.isArray(cauHoi) || !cauHoi.some(laCauChonCayBieu)) return;
  const conSongGoc = Array.isArray(soCa.ungVien?.conSong) ? soCa.ungVien.conSong : [];
  const nut = String(kqBoDiBacCuoi?.nutHienTai || soCa.vet.at(-1)?.chon || (nhom4ChoSan ? `bieu:${nhom4ChoSan}` : '')).trim();
  const maNut = boTd(chuanMaBieu(nut) || '');
  const bac = maNut.length <= 4 ? 4 : 6;
  const nodeKey = nut || conSongGoc.map(String).sort().join('|') || 'KHONG_RO';

  const la8MoRong = moRongLa8TuConSong(conSongGoc, nhom4ChoSan, bangLa8);
  const tapUngVien = la8MoRong.length >= 2 ? la8MoRong : conSongGoc.map((x) => chuanMaBieu(x)).filter(Boolean);
  const moTa = rutMoTaKhach(soCa);
  const h = hopNhatCauHoi({ ungVien: tapUngVien, moTa });

  const khoaDaCo = new Set([
    ...((soCa.duKien || []).filter((d) => d && d.hopLe === true && d.giaTri !== 'KHONG_RO').map((d) => d.khoa)),
    ...((soCa.luotHoi?.cauDaHoi || [])),
  ]);
  const dsCauSubtree = (h.cauCoTheHoi || []).filter((c) => (
    c
    && c.nguon !== 'CAY_BIEU'
    && !laCauChonCayBieu(c)
    && !khoaDaCo.has(c.khoa)
    && cauTachDuoc(c, tapUngVien)
  ));
  const dsCauDeHon = la8MoRong.length >= 2 && conSongGoc.length >= 2
    ? dsCauSubtree.filter((c) => cauTachNhanhTaiNut(c, tapUngVien, conSongGoc))
    : dsCauSubtree;

  const tapGopLuot = new Set();
  const tapDonLeLuot = new Set();
  for (const c of dsCauDeHon) {
    if (c.nguon) {
      tapGopLuot.add(c.nguon);
      tapDonLeLuot.add(c.nguon);
    }
    for (const tv of c.trungVoi || []) {
      if (tv && tv.nguon) tapDonLeLuot.add(tv.nguon);
    }
  }

  let nodeInfo = tt.nutMap.get(nodeKey);
  if (!nodeInfo) {
    nodeInfo = {
      nodeKey,
      nut,
      bac,
      soCaGap: 0,
      soCaCoCauS8DeHon: 0,
      soLuotGap: 0,
      soLuotCoCauS8DeHon: 0,
      coCauS8DeHon: false,
      coCauS8TrongCayCon: false,
      gop: new Set(),
      donLe: new Set(),
    };
    tt.nutMap.set(nodeKey, nodeInfo);
  }
  nodeInfo.soLuotGap += 1;
  if (!caTheoDoi.nutDaGapTrongCa.has(nodeKey)) {
    caTheoDoi.nutDaGapTrongCa.add(nodeKey);
    nodeInfo.soCaGap += 1;
  }
  if (dsCauSubtree.length > 0) nodeInfo.coCauS8TrongCayCon = true;
  if (dsCauDeHon.length > 0) {
    nodeInfo.coCauS8DeHon = true;
    nodeInfo.soLuotCoCauS8DeHon += 1;
    if (!caTheoDoi.nutDeHonTrongCa.has(nodeKey)) {
      caTheoDoi.nutDeHonTrongCa.add(nodeKey);
      nodeInfo.soCaCoCauS8DeHon += 1;
    }
    for (const ng of tapGopLuot) nodeInfo.gop.add(ng);
    for (const ng of tapDonLeLuot) nodeInfo.donLe.add(ng);
  }

  const oBac = bac === 4 ? tt.bac4 : tt.bac6;
  for (const o of [oBac, tt.tong]) {
    o.soLuotGap += 1;
    if (dsCauSubtree.length > 0) o.soLuotCoCauS8TrongCayCon += 1;
    if (dsCauDeHon.length > 0) {
      o.soLuotCoCauS8DeHon += 1;
      o.tongCauS8DeHonTaiLuot += dsCauDeHon.length;
      congTapDauDocS8(o.theoLuot, tapGopLuot, tapDonLeLuot);
    }
  }

  if (bac === 4) {
    caTheoDoi.gap4 = true;
    if (dsCauSubtree.length > 0) caTheoDoi.cayCon4 = true;
    if (dsCauDeHon.length > 0) {
      caTheoDoi.deHon4 = true;
      for (const ng of tapGopLuot) caTheoDoi.gop4.add(ng);
      for (const ng of tapDonLeLuot) caTheoDoi.donLe4.add(ng);
    }
  } else {
    caTheoDoi.gap6 = true;
    if (dsCauSubtree.length > 0) caTheoDoi.cayCon6 = true;
    if (dsCauDeHon.length > 0) {
      caTheoDoi.deHon6 = true;
      for (const ng of tapGopLuot) caTheoDoi.gop6.add(ng);
      for (const ng of tapDonLeLuot) caTheoDoi.donLe6.add(ng);
    }
  }
  if (dsCauDeHon.length > 0) {
    caTheoDoi.soLuotDeHon += 1;
    for (const ng of tapGopLuot) caTheoDoi.gopTong.add(ng);
    for (const ng of tapDonLeLuot) caTheoDoi.donLeTong.add(ng);
  }

  if (dsCauDeHon.length > 0 && (nguoi === NGUOI_GIA_LAP.IM_LANG || nguoi === NGUOI_GIA_LAP.TIEN_TRI)) {
    const cDau = dsCauDeHon[0];
    const ph = await traLoiFn([cDau], ca);
    if (Array.isArray(ph.cauBay) && ph.cauBay.length) {
      const trongPhamVi = Boolean(ca.maDung && khopMaTrongGiu(ca.maDung, cDau.ungVienPhanBiet));
      for (let i = 0; i < ph.cauBay.length; i += 1) {
        tt.cauBayS8 += 1;
        if (trongPhamVi) tt.cauBayTrongPhamVi += 1;
        else tt.cauBayNgoaiPhamVi += 1;
      }
    }
    const dk = Array.isArray(ph.duKien) ? ph.duKien.find((d) => d && d.khoa === cDau.khoa) : null;
    if (dk && dk.giaTri && dk.giaTri !== 'KHONG_RO') {
      const kqAp = apDungTraLoi(tapUngVien, cDau, dk.giaTri);
      if (ca.maDung && tapUngVien.includes(ca.maDung) && !kqAp.conSong.includes(ca.maDung)) {
        tt.maDungBiS8Loai += 1;
        if (nguoi === NGUOI_GIA_LAP.IM_LANG) {
          caTheoDoi.matMaDungImLang = true;
          if (tt.mauMatMaDungImLang.length < 20) {
            tt.mauMatMaDungImLang.push({ id: ca.id, maDung: ca.maDung, nut, khoa: cDau.khoa });
          }
        }
        if (tt.mauMaDungBiLoai.length < 20) {
          const optChon = (cDau.luaChon || []).find((o) => String(o.value) === String(dk.giaTri));
          tt.mauMaDungBiLoai.push({
            id: ca.id,
            maDung: ca.maDung,
            bac,
            nut,
            khoa: cDau.khoa,
            nguon: cDau.nguon,
            noiDung: cDau.noiDung,
            luaChon: dk.giaTri,
            nhanLuaChon: optChon ? String(optChon.labelVi || optChon.value) : String(dk.giaTri),
            canCuCau: cDau.canCuCau || [],
          });
        }
      }
    }
  }
}

function chotCaCayBieuS8(tt, caTheoDoi) {
  if (!caTheoDoi || (!caTheoDoi.gap4 && !caTheoDoi.gap6)) return;
  if (caTheoDoi.gap4) {
    tt.bac4.soCaGap += 1;
    if (caTheoDoi.cayCon4) tt.bac4.soCaCoCauS8TrongCayCon += 1;
    if (caTheoDoi.deHon4) {
      tt.bac4.soCaCoCauS8DeHon += 1;
      congTapDauDocS8(tt.bac4.theoCa, caTheoDoi.gop4, caTheoDoi.donLe4);
    } else {
      tt.bac4.soCaKhongCoCauS8DeHon += 1;
    }
  }
  if (caTheoDoi.gap6) {
    tt.bac6.soCaGap += 1;
    if (caTheoDoi.cayCon6) tt.bac6.soCaCoCauS8TrongCayCon += 1;
    if (caTheoDoi.deHon6) {
      tt.bac6.soCaCoCauS8DeHon += 1;
      congTapDauDocS8(tt.bac6.theoCa, caTheoDoi.gop6, caTheoDoi.donLe6);
    } else {
      tt.bac6.soCaKhongCoCauS8DeHon += 1;
    }
  }
  tt.tong.soCaGap += 1;
  if (caTheoDoi.cayCon4 || caTheoDoi.cayCon6) tt.tong.soCaCoCauS8TrongCayCon += 1;
  if (caTheoDoi.deHon4 || caTheoDoi.deHon6) {
    tt.tong.soCaCoCauS8DeHon += 1;
    congTapDauDocS8(tt.tong.theoCa, caTheoDoi.gopTong, caTheoDoi.donLeTong);
  } else {
    tt.tong.soCaKhongCoCauS8DeHon += 1;
  }
  const kLuot = String(caTheoDoi.soLuotDeHon);
  tt.phanBoLuotS8DeHonMoiCa[kLuot] = (tt.phanBoLuotS8DeHonMoiCa[kLuot] || 0) + 1;
  if (!caTheoDoi.matMaDungImLang) tt.soCaGiuMaDung += 1;
}

function chotThongKeCayBieuS8(tt) {
  const dsNut = [...tt.nutMap.values()].sort((a, b) => (
    (b.soCaGap - a.soCaGap)
    || (b.soLuotGap - a.soLuotGap)
    || (a.nodeKey < b.nodeKey ? -1 : a.nodeKey > b.nodeKey ? 1 : 0)
  ));
  for (const n of dsNut) {
    const oBac = n.bac === 4 ? tt.bac4 : tt.bac6;
    for (const o of [oBac, tt.tong]) {
      o.soNutGap += 1;
      if (n.coCauS8TrongCayCon) o.soNutCoCauS8TrongCayCon += 1;
      if (n.coCauS8DeHon) {
        o.soNutCoCauS8DeHon += 1;
        congTapDauDocS8(o.theoNut, n.gop, n.donLe);
      } else {
        o.soNutKhongCoCauS8DeHon += 1;
      }
    }
  }
  const dinhDangNut = (n) => ({
    nodeKey: n.nodeKey,
    nut: n.nut,
    bac: n.bac,
    soCaGap: n.soCaGap,
    soCaCoCauS8DeHon: n.soCaCoCauS8DeHon,
    soLuotGap: n.soLuotGap,
    soLuotCoCauS8DeHon: n.soLuotCoCauS8DeHon,
    theoDauDocGop: [...n.gop].sort(),
    theoDauDocDonLe: [...n.donLe].sort(),
  });
  const top30NutCoCauS8DeHon = dsNut.filter((n) => n.coCauS8DeHon).slice(0, 30).map(dinhDangNut);
  const top30NutKhongCoCauS8DeHon = dsNut.filter((n) => !n.coCauS8DeHon).slice(0, 30).map(dinhDangNut);
  const nhom4KhongCoCauDeHon = dsNut
    .filter((n) => n.bac === 4 && !n.coCauS8DeHon)
    .map((n) => ({ nhom4: boTd(chuanMaBieu(n.nut) || n.nodeKey), soCa: n.soCaGap, soLuot: n.soLuotGap }));
  const pn6KhongCoCauDeHon = dsNut
    .filter((n) => n.bac === 6 && !n.coCauS8DeHon)
    .map((n) => ({ nut: n.nut, ma: chuanMaBieu(n.nut) || n.nodeKey, soCa: n.soCaGap, soLuot: n.soLuotGap }));

  return {
    soNutCayBieu: tt.tong.soNutGap,
    soNutCayBieuCoCauS8DeHon: tt.tong.soNutCoCauS8DeHon,
    soNutCayBieuKhongCoCauS8DeHon: tt.tong.soNutKhongCoCauS8DeHon,
    soCaGapCayBieu: tt.tong.soCaGap,
    soCaCayBieuCoCauS8DeHon: tt.tong.soCaCoCauS8DeHon,
    soCaCayBieuKhongCoCauS8DeHon: tt.tong.soCaKhongCoCauS8DeHon,
    bac4: tt.bac4,
    bac6: tt.bac6,
    tong: tt.tong,
    phanBoLuotS8DeHonMoiCa: tt.phanBoLuotS8DeHonMoiCa,
    cauBayTrongPhamVi: tt.cauBayTrongPhamVi,
    cauBayNgoaiPhamVi: tt.cauBayNgoaiPhamVi,
    cauBayS8: tt.cauBayS8,
    maDungBiS8Loai: tt.maDungBiS8Loai,
    mauMaDungBiLoai: tt.mauMaDungBiLoai,
    soCaGiuMaDung: tt.soCaGiuMaDung,
    mauMatMaDungImLang: tt.mauMatMaDungImLang,
    top30NutCoCauS8DeHon,
    top30NutKhongCoCauS8DeHon,
    nhom4KhongCoCauDeHon,
    pn6KhongCoCauDeHon,
  };
}

const QUY_TAC_MO_DAU_KHONG_NGHIA = 'Chuan hoa NFC, chu thuong, tach token chu/so; chi dem tu co nghia la token toan chu cai Unicode >= 2 ky tu (loai so thuan va ma lan chu-so nhu L4951405, S200) khong thuoc tap tu noi/nhan (cua, va, hoac, cho, trong, de, tu, den, voi, la, co, khong, cac, nhung, mot, khi, nhu, tren, duoi, bang, vao, ra, theo, hieu, nhan, ma, mau, tm, model, code, no, item, pn, sn, sku, lot, ver); neu < 3 tu co nghia thi xep O 1.';
const TU_NOI_NHAN_MO_DAU = new Set([
  'của', 'và', 'hoặc', 'cho', 'trong', 'để', 'từ', 'đến', 'với', 'là', 'có', 'không',
  'các', 'những', 'một', 'khi', 'như', 'trên', 'dưới', 'bằng', 'vào', 'ra', 'theo',
  'hiệu', 'nhãn', 'mã', 'mẫu', 'tm', 'model', 'code', 'no', 'item', 'pn', 'sn', 'sku', 'lot', 'ver',
]);
const KENH_PHEU_THONG_KE = [
  'K_CAU_LUAT',
  'K_BIEU_THUE',
  'K_THUC_THE',
  'K_THUONG_MAI',
  'K_TIEN_LE',
  'K_DE_NHAM',
  'K_LIEN_TUONG',
];

export function phanTichMoDauKhongNghia(moDau) {
  const sach = String(moDau || '').normalize('NFC').trim();
  const tokens = sach.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const tuCoNghia = tokens.filter((t) => /^\p{L}{2,}$/u.test(t) && !TU_NOI_NHAN_MO_DAU.has(t));
  const lyDo = !tokens.length
    ? 'RONG_HOAC_KY_HIEU'
    : tuCoNghia.length === 0
      ? 'CHI_MA_HANG_SO_KY_HIEU'
      : 'DUOI_3_TU_CO_NGHIA';
  return {
    laKhongNghia: tuCoNghia.length < 3,
    soTuCoNghia: tuCoNghia.length,
    tuCoNghia,
    tongToken: tokens.length,
    lyDo,
  };
}

function topNKhoanDem(map, tenKhoa, gioiHan = 20) {
  return sapXepDemKhongCoCau(map, tenKhoa).slice(0, gioiHan);
}

function taoOBoLotGhepChuoi() {
  return { soCa: 0, theoChuong: new Map(), mau20CaDau: [] };
}

export function taoThongKeGhepChuoi() {
  return {
    quyTacMoDauKhongNghia: QUY_TAC_MO_DAU_KHONG_NGHIA,
    dsViTriThuTuDoc: [],
    viTriTrongThuTuDoc: {
      dungDau: { nhan: 'Dung dau', tong: 0, giuDuoc: 0, roi: 0, chuyenGia: 0 },
      thu2Den5: { nhan: 'Thu 2 den 5', tong: 0, giuDuoc: 0, roi: 0, chuyenGia: 0 },
      thu6Den40: { nhan: 'Thu 6 den 40', tong: 0, giuDuoc: 0, roi: 0, chuyenGia: 0 },
      khongCo: { nhan: 'Khong co trong thu tu doc', tong: 0, giuDuoc: 0, roi: 0, chuyenGia: 0 },
    },
    soNhomConSongTop5: {
      tong: 0,
      motNhom: 0,
      haiNhom: 0,
      tuBaNhomTroLen: 0,
      khongConNhom: 0,
      dungHetCau: 0,
    },
    namO: {
      moDauKhongNghia: taoOBoLotGhepChuoi(),
      ngoaiDanhSachPheu: {
        ...taoOBoLotGhepChuoi(),
        kenhCoKetQua: {
          K_CAU_LUAT: 0,
          K_BIEU_THUE: 0,
          K_THUC_THE: 0,
          K_THUONG_MAI: 0,
          K_TIEN_LE: 0,
          K_DE_NHAM: 0,
          K_LIEN_TUONG: 0,
          K_LOAI_TRU_DO_THI: 0,
          khongKenhNao: 0,
        },
        nhomDungDauPheu: new Map(),
        nhomDungDauThuTuDoc: new Map(),
        coTrongLuoiHoSoVeConLai: 0,
      },
      ngoaiCuaSo: {
        ...taoOBoLotGhepChuoi(),
        phanBoViTri: { '6_10': 0, '11_20': 0, '21_40': 0, khac: 0 },
      },
      biLoaiTrongCuaSo: {
        ...taoOBoLotGhepChuoi(),
        cauLoaiNham: new Map(),
        theoNguonLoai: { theoCauHoi: 0, theoDuKienTuLoiKhach: 0 },
      },
      khac: taoOBoLotGhepChuoi(),
    },
  };
}

function rutThuTuDoc4So(rLap) {
  return [...new Set((Array.isArray(rLap?.thuTuDoc) ? rLap.thuTuDoc : []).map(String).filter((m) => /^\d{4}$/.test(m)))];
}

function timViTriNhomDung(thuTu, ca) {
  const dsNhom = ca.maDung
    ? [String(ca.maDung).slice(0, 4)]
    : (Array.isArray(ca.nhomDung) ? ca.nhomDung.map((m) => String(m).slice(0, 4)) : []);
  let minIdx = -1;
  for (const m4 of dsNhom) {
    const idx = thuTu.indexOf(m4);
    if (idx >= 0 && (minIdx < 0 || idx < minIdx)) minIdx = idx;
  }
  return minIdx;
}

function capNhatViTriVaTop5GhepChuoi(tk, { rLap, soCa, loiRaCuoi, ca, ketCuc }) {
  const thuTu = rutThuTuDoc4So(rLap);
  const idx = timViTriNhomDung(thuTu, ca);
  tk.dsViTriThuTuDoc.push(idx >= 0 ? idx + 1 : 41);
  const oViTri = idx === 0
    ? tk.viTriTrongThuTuDoc.dungDau
    : (idx >= 1 && idx <= 4)
      ? tk.viTriTrongThuTuDoc.thu2Den5
      : idx >= 5
        ? tk.viTriTrongThuTuDoc.thu6Den40
        : tk.viTriTrongThuTuDoc.khongCo;
  oViTri.tong += 1;
  oViTri[ketCuc] += 1;

  if (idx >= 0 && idx <= 4) {
    const t5 = tk.soNhomConSongTop5;
    t5.tong += 1;
    const chang = soCa?.ghepChuoi?.chang;
    const soConSong = chang === 'BO_DI_BAC_CHOT'
      ? 1
      : (Array.isArray(soCa?.ghepChuoi?.conSongBac4) ? soCa.ghepChuoi.conSongBac4.length : 0);
    if (soConSong === 1) t5.motNhom += 1;
    else if (soConSong === 2) t5.haiNhom += 1;
    else if (soConSong >= 3) t5.tuBaNhomTroLen += 1;
    else t5.khongConNhom += 1;
    if (loiRaCuoi?.loai === 'CO_DIEU_KIEN' && loiRaCuoi?.lyDo === 'KHONG_CON_CAU_HOI') {
      t5.dungHetCau += 1;
    }
  }
}

function ghiVaoOGhepChuoi(o, { ca, moDau, chuong, chiTiet }) {
  o.soCa += 1;
  o.theoChuong.set(chuong, (o.theoChuong.get(chuong) || 0) + 1);
  if (o.mau20CaDau.length < 20) {
    o.mau20CaDau.push({
      id: ca.id,
      maDung: ca.maDung,
      loiMoDau: moDau,
      chiTiet,
    });
  }
}

function maBiLoaiKhopCa(maRaw, ca, nhomThieu) {
  const ma = chuanMaBieu(maRaw) || String(maRaw || '').trim();
  if (!ma) return false;
  if (ca.maDung) {
    if (ma === ca.maDung) return true;
    if (ma.includes(':td')) return laConChauBieu(`bieu:${ma}`, `bieu:${ca.maDung}`);
    return cungNhanhMa(boTd(ma), ca.maDung);
  }
  return nhomThieu.some((m4) => cungNhanhMa(boTd(ma), m4));
}

export async function phanLoaiCaCoDieuKienLotGhepChuoi(tk, { ca, moDau, rLap, soCa, loiRaCuoi, cauHoiTrongCa, boKenh, pheuFn = null }) {
  const dapAn = loiRaCuoi?.dapAnDieuKien || [];
  const nhomDungList = ca.maDung
    ? [String(ca.maDung).slice(0, 4)]
    : (Array.isArray(ca.nhomDung) ? ca.nhomDung.map((m) => String(m).slice(0, 4)) : []);
  const nhomThieu = ca.maDung
    ? nhomDungList
    : nhomDungList.filter((m4) => !dapAn.some((n) => cungNhanhMa(boTd(n.ma), m4)));
  const nhomXet = nhomThieu.length ? nhomThieu : nhomDungList;
  const chuong = ca.maDung ? String(ca.maDung).slice(0, 2) : (nhomXet[0] ? nhomXet[0].slice(0, 2) : '00');

  const ptMoDau = phanTichMoDauKhongNghia(moDau);
  if (ptMoDau.laKhongNghia) {
    ghiVaoOGhepChuoi(tk.namO.moDauKhongNghia, {
      ca,
      moDau,
      chuong,
      chiTiet: {
        lyDo: ptMoDau.lyDo,
        soTuCoNghia: ptMoDau.soTuCoNghia,
        tuCoNghia: ptMoDau.tuCoNghia,
      },
    });
    return;
  }

  const thuTu = rutThuTuDoc4So(rLap);
  const docDau = (Array.isArray(soCa?.ghepChuoi?.docDau) ? soCa.ghepChuoi.docDau : []).map(String);
  const inDocDau = nhomXet.some((m4) => docDau.includes(m4));
  let viTriMin = -1;
  for (const m4 of nhomXet) {
    const idx = thuTu.indexOf(m4);
    if (idx >= 0 && (viTriMin < 0 || idx < viTriMin)) viTriMin = idx;
  }

  if (!inDocDau && viTriMin < 0) {
    const pheu = pheuFn
      ? await pheuFn({ truyVan: moDau, boKenh, gioiHanNhom: 200 })
      : await hopNhatUngVien4So({ truyVan: moDau, boKenh, gioiHanNhom: 200 });
    const inBiBac = (rLap?.biBac || []).find((x) => nhomXet.includes(x.ma4)) || null;
    const inPheuLuoi = (rLap?.truongHop || []).some((x) => nhomXet.includes(x.ma4))
      || (rLap?.nhomDaThay || []).some((m) => nhomXet.includes(m))
      || (pheu?.ungVien4So || []).some((u) => nhomXet.includes(u.ma4));
    if (!inBiBac && !inPheuLuoi) {
      const o2 = tk.namO.ngoaiDanhSachPheu;
      const theoKenh = pheu?.thongKe?.theoKenh || {};
      const kenhCoKq = [];
      for (const k of KENH_PHEU_THONG_KE) {
        if ((theoKenh[k] || 0) > 0) {
          o2.kenhCoKetQua[k] += 1;
          kenhCoKq.push(k);
        }
      }
      if ((pheu?.thongKe?.soDichLoaiTru || 0) > 0) {
        o2.kenhCoKetQua.K_LOAI_TRU_DO_THI += 1;
        kenhCoKq.push('K_LOAI_TRU_DO_THI');
      }
      if (!kenhCoKq.length) o2.kenhCoKetQua.khongKenhNao += 1;

      const dauPheu = pheu?.ungVien4So?.[0]?.ma4 || null;
      const dauThuTu = thuTu[0] || null;
      if (dauPheu) o2.nhomDungDauPheu.set(dauPheu, (o2.nhomDungDauPheu.get(dauPheu) || 0) + 1);
      if (dauThuTu) o2.nhomDungDauThuTuDoc.set(dauThuTu, (o2.nhomDungDauThuTuDoc.get(dauThuTu) || 0) + 1);

      const trongLuoiPhu = (rLap?.nhomConLai || []).some((m) => nhomXet.includes(m))
        || (rLap?.nhomTheoHoSo || []).some((m) => nhomXet.includes(m))
        || (rLap?.nhomTheoVe || []).some((m) => nhomXet.includes(m));
      if (trongLuoiPhu) o2.coTrongLuoiHoSoVeConLai += 1;

      ghiVaoOGhepChuoi(o2, {
        ca,
        moDau,
        chuong,
        chiTiet: {
          kenhCoKetQua: kenhCoKq,
          nhomDungDauPheu: dauPheu,
          nhomDungDauThuTuDoc: dauThuTu,
          coTrongLuoiHoSoVeConLai: trongLuoiPhu,
        },
      });
      return;
    }

    ghiVaoOGhepChuoi(tk.namO.khac, {
      ca,
      moDau,
      chuong,
      chiTiet: {
        lyDoKhac: inBiBac ? 'BI_BAC_O_BUOC_0' : 'CO_TRONG_PHEU_NGOAI_THU_TU_DOC_40',
        ...(inBiBac ? { biBac: { ma4: inBiBac.ma4, lyDo: inBiBac.lyDo, tu: inBiBac.tu || null } } : {}),
        nhomDungDauThuTuDoc: thuTu[0] || null,
      },
    });
    return;
  }

  if (!inDocDau && viTriMin >= 0) {
    const o3 = tk.namO.ngoaiCuaSo;
    const viTri = viTriMin + 1;
    if (viTri >= 6 && viTri <= 10) o3.phanBoViTri['6_10'] += 1;
    else if (viTri >= 11 && viTri <= 20) o3.phanBoViTri['11_20'] += 1;
    else if (viTri >= 21 && viTri <= 40) o3.phanBoViTri['21_40'] += 1;
    else o3.phanBoViTri.khac += 1;

    ghiVaoOGhepChuoi(o3, {
      ca,
      moDau,
      chuong,
      chiTiet: {
        viTriThuTuDoc: viTri,
        soNhomThuTuDoc: thuTu.length,
        soNhomTrongCuaSo: docDau.length,
      },
    });
    return;
  }

  if (inDocDau) {
    const biLoai = (soCa?.ungVien?.biLoai || []).find((b) => maBiLoaiKhopCa(b?.ma, ca, nhomXet)) || null;
    if (biLoai) {
      const o4 = tk.namO.biLoaiTrongCuaSo;
      const khoaCau = (biLoai.duKien && biLoai.duKien[0]) || 'KHONG_RO';
      const q = cauHoiTrongCa.get(khoaCau) || (biLoai.cungCau ? cauHoiTrongCa.get(biLoai.cungCau) : null) || null;
      const d = (soCa?.duKien || []).find((x) => x && x.khoa === khoaCau && x.hopLe === true && x.giaTri !== 'KHONG_RO') || null;
      const nguonCau = q?.nguon || biLoai.canCuCau?.[0]?.nguon || biLoai.canCuCau?.[0]?.idCau || 'KHONG_RO';
      const noiDungCau = q?.noiDung || null;
      const giaTriChon = d?.giaTri || null;
      const optChon = q && Array.isArray(q.luaChon) ? q.luaChon.find((o) => String(o.value) === String(giaTriChon)) : null;
      const nhanLuaChon = optChon ? String(optChon.labelVi || optChon.value) : giaTriChon;
      const loaiBc = d?.bangChung?.loai || null;
      if (loaiBc === 'LOI_KHACH' || loaiBc === 'TAI_LIEU' || loaiBc === 'MAY_SUY') {
        o4.theoNguonLoai.theoDuKienTuLoiKhach += 1;
      } else {
        o4.theoNguonLoai.theoCauHoi += 1;
      }

      const cu = o4.cauLoaiNham.get(khoaCau) || { khoaCau, nguonCau, noiDungCau, soCa: 0 };
      cu.soCa += 1;
      if (!cu.noiDungCau && noiDungCau) cu.noiDungCau = noiDungCau;
      o4.cauLoaiNham.set(khoaCau, cu);

      ghiVaoOGhepChuoi(o4, {
        ca,
        moDau,
        chuong,
        chiTiet: {
          bacLoai: biLoai.bac || xacDinhBacDungTuVet(soCa),
          maBiLoai: biLoai.ma,
          khoaCau,
          nguonCau,
          noiDungCau,
          luaChonTienTri: giaTriChon,
          nhanLuaChon,
          bangChung: d?.bangChung || null,
          ...(biLoai.cungCau ? { cungCau: biLoai.cungCau } : {}),
        },
      });
      return;
    }

    ghiVaoOGhepChuoi(tk.namO.khac, {
      ca,
      moDau,
      chuong,
      chiTiet: {
        lyDoKhac: 'TRONG_CUA_SO_NHUNG_KHONG_CO_BAN_GHI_BI_LOAI',
        chang: soCa?.ghepChuoi?.chang || null,
      },
    });
    return;
  }

  ghiVaoOGhepChuoi(tk.namO.khac, {
    ca,
    moDau,
    chuong,
    chiTiet: {
      lyDoKhac: 'KHAC',
      chang: soCa?.ghepChuoi?.chang || null,
    },
  });
}

function chotOBoLotGhepChuoi(o) {
  return {
    soCa: o.soCa,
    tongSoChuong: o.theoChuong.size,
    top20Chuong: topNKhoanDem(o.theoChuong, 'chuong', 20),
    mau20CaDau: o.mau20CaDau,
  };
}

export function chotThongKeGhepChuoi(tk) {
  const o2 = tk.namO.ngoaiDanhSachPheu;
  const o3 = tk.namO.ngoaiCuaSo;
  const o4 = tk.namO.biLoaiTrongCuaSo;
  const top20CauLoaiNham = [...o4.cauLoaiNham.values()]
    .sort((a, b) => (b.soCa - a.soCa) || (a.khoaCau < b.khoaCau ? -1 : a.khoaCau > b.khoaCau ? 1 : 0))
    .slice(0, 20);
  const dsViTri = Array.isArray(tk.dsViTriThuTuDoc) ? tk.dsViTriThuTuDoc : [];
  const trong40 = dsViTri.filter((x) => x >= 1 && x <= 40);
  const trungViToanBoVal = tinhTrungViSo(dsViTri);
  const viTriTrungVi = {
    tongCa: dsViTri.length,
    ngoai40: dsViTri.filter((x) => x > 40).length,
    trong5Dau: dsViTri.filter((x) => x >= 1 && x <= 5).length,
    trong10Dau: dsViTri.filter((x) => x >= 1 && x <= 10).length,
    trong40Dau: trong40.length,
    trungViToanBo: trungViToanBoVal != null && trungViToanBoVal > 40 ? '>40' : trungViToanBoVal,
    trungViToanBoSo: trungViToanBoVal,
    trungViTrong40: tinhTrungViSo(trong40),
    p25ToanBo: tinhPhanViSo(dsViTri, 0.25),
    p75ToanBo: tinhPhanViSo(dsViTri, 0.75),
  };
  return {
    quyTacMoDauKhongNghia: tk.quyTacMoDauKhongNghia,
    viTriTrongThuTuDoc: tk.viTriTrongThuTuDoc,
    viTriTrungVi,
    soNhomConSongTop5: tk.soNhomConSongTop5,
    namO: {
      moDauKhongNghia: chotOBoLotGhepChuoi(tk.namO.moDauKhongNghia),
      ngoaiDanhSachPheu: {
        ...chotOBoLotGhepChuoi(o2),
        kenhCoKetQua: o2.kenhCoKetQua,
        coTrongLuoiHoSoVeConLai: o2.coTrongLuoiHoSoVeConLai,
        top20NhomDungDauPheu: topNKhoanDem(o2.nhomDungDauPheu, 'nhom4', 20),
        top20NhomDungDauThuTuDoc: topNKhoanDem(o2.nhomDungDauThuTuDoc, 'nhom4', 20),
      },
      ngoaiCuaSo: {
        ...chotOBoLotGhepChuoi(o3),
        phanBoViTri: o3.phanBoViTri,
      },
      biLoaiTrongCuaSo: {
        ...chotOBoLotGhepChuoi(o4),
        theoNguonLoai: o4.theoNguonLoai,
        top20CauLoaiNham,
      },
      khac: chotOBoLotGhepChuoi(tk.namO.khac),
    },
  };
}

function taoOThongKeBac() {
  return {
    tong: 0,
    hetCauDeHoi: 0,
    cauThamChieuBiLoc: 0,
    khachTraLoiKhongRo: 0,
    chuaPhuTuDien: 0,
    hetLuotHoi: 0,
    chuaDuCanCu: 0,
    tienLeLechMa: 0,
    khongUngVienHoacB0: 0,
    khac: 0,
    chiTietHetCau: { cauMoHoKhongLuaChon: 0, rongHoacDaHoiHet: 0 },
    chiTietChuaDuCanCu: { reviewTienLe: 0, chuaDatKiemVetHoacLa: 0 },
  };
}

function taoONhomChuong() {
  return {
    soCa: 0,
    chotDung: 0,
    chotSai: 0,
    treo: 0,
    coDieuKienChua: 0,
    coDieuKienLot: 0,
    chuyenGia: 0,
    chuyenGiaTheoLyDo: {},
    thuLai: 0,
    dungBac4: 0,
    dungBac6: 0,
    dungBac8: 0,
  };
}

function xacDinhBacDungTuVet(soCa) {
  const vet = Array.isArray(soCa?.vet) ? soCa.vet : [];
  if (!vet.length) return 4;
  const maxBac = Math.max(...vet.map((b) => Number(b?.bac) || 0));
  if (maxBac >= 8) return 8;
  if (maxBac >= 6) return 6;
  return 4;
}

function phanLoaiNguyenNhanDung(soCa, daKetThuc, loiRaCuoi, kqBoDiBacCuoi) {
  const coThamChieu = (soCa?.cauCoTheHoi || []).some((c) => c && c.loaiCau === 'THAM_CHIEU');
  if (!daKetThuc || !loiRaCuoi) return 'khac';
  if (loiRaCuoi.lyDo === 'CHUA_PHU_TU_DIEN' || soCa?.trangThaiBoDiBac === 'CHUA_PHU_TU_DIEN') {
    return 'chuaPhuTuDien';
  }
  if (coThamChieu && (
    (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'KHONG_CON_CAU_HOI')
    || (loiRaCuoi.loai === 'CHUYEN_GIA' && loiRaCuoi.lyDo === 'KHONG_UNG_VIEN')
  )) {
    return 'cauThamChieuBiLoc';
  }
  if (loiRaCuoi.loai === 'CO_DIEU_KIEN') {
    if (loiRaCuoi.lyDo === 'NGUOI_TRA_LOI_KHONG_RO') return 'khachTraLoiKhongRo';
    if (loiRaCuoi.lyDo === 'KHONG_CON_CAU_HOI') return 'hetCauDeHoi';
    if (loiRaCuoi.lyDo === 'HET_LUOT_HOI') return 'hetLuotHoi';
    if (loiRaCuoi.lyDo === 'TIEN_LE_LECH_MA') return 'tienLeLechMa';
  }
  if (loiRaCuoi.loai === 'CHUYEN_GIA') {
    if (loiRaCuoi.lyDo === 'CHUA_DU_CAN_CU') return 'chuaDuCanCu';
    if (loiRaCuoi.lyDo === 'KHONG_UNG_VIEN') return 'khongUngVienHoacB0';
  }
  if (kqBoDiBacCuoi?.trangThai === 'CHUA_PHU_TU_DIEN') return 'chuaPhuTuDien';
  return 'khac';
}

/** Nạp bộ thu-sach-hai-phan (tách theo dấu gạch có cách hai bên) hoặc 4so-phan-van. */
export function napBoThu(tenBo = 'thu-sach-hai-phan', buoc = 4, gioiHan = 0) {
  const ds = [];
  if (tenBo === 'thu-sach-hai-phan') {
    const kho = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
    const r = phanLoaiKho(kho);
    const tatCa = [];
    for (const c of r.ca) {
      const m = /\s[-–—]\s/.exec(c.ten);
      if (!m) continue;
      const truoc = c.ten.slice(0, m.index).trim();
      const sau = c.ten.slice(m.index + m[0].length).trim();
      if (truoc.length < 3 || sau.length < 15) continue;
      tatCa.push({
        id: c.id,
        ten: c.ten,
        loiMoDau: truoc,
        hoSoThat: sau,
        maDung: c.id.split(':')[0],
        nhomDung: c.nhomDung,
      });
    }
    for (let i = 0; i < tatCa.length; i += Math.max(1, buoc)) {
      ds.push(tatCa[i]);
      if (gioiHan > 0 && ds.length >= gioiHan) break;
    }
    return { ds, tongBo: tatCa.length };
  }
  if (tenBo === '4so-phan-van') {
    const tatCa = [];
    for (const tep of ['4so-v1.jsonl', '4so-v2.jsonl']) {
      const p = path.join(GOC, 'data/bo-chuan', tep);
      if (!fs.existsSync(p)) continue;
      for (const dong of fs.readFileSync(p, 'utf8').split('\n')) {
        if (!dong.trim()) continue;
        const o = JSON.parse(dong);
        if (o.ketQua !== 'PHAN_VAN') continue;
        tatCa.push({
          id: `${tep.slice(4, 6)}-${o.ca}`,
          ten: o.moTa,
          loiMoDau: o.moTa,
          hoSoThat: o.moTa,
          maDung: null,
          nhomDung: (o.nhom || []).map(String),
        });
      }
    }
    for (let i = 0; i < tatCa.length; i += Math.max(1, buoc)) {
      ds.push(tatCa[i]);
      if (gioiHan > 0 && ds.length >= gioiHan) break;
    }
    return { ds, tongBo: tatCa.length };
  }
  throw new Error(`Bộ thử không hợp lệ: ${tenBo}`);
}

function demNhomDungTrongBang(dapAnDieuKien, ca) {
  const nhanh = Array.isArray(dapAnDieuKien) ? dapAnDieuKien : [];
  if (ca.maDung) {
    return nhanh.some((n) => cungNhanhMa(boTd(n.ma), ca.maDung));
  }
  const nhom = Array.isArray(ca.nhomDung) ? ca.nhomDung : [];
  return nhom.length > 0 && nhom.every((m4) => nhanh.some((n) => cungNhanhMa(boTd(n.ma), m4)));
}

function kiemTraBacChungMinh(soCa, ca) {
  const bac = soCa.bacDaChungMinh;
  if (bac == null || bac < 4) return { bac: null, dung: null };
  const nutCuoi = boTd(chuanMaBieu(soCa.vet[soCa.vet.length - 1]?.chon));
  if (!nutCuoi) return { bac, dung: false };
  if (ca.maDung) {
    const dich = ca.maDung;
    if (bac === 4) return { bac, dung: nutCuoi.slice(0, 4) === dich.slice(0, 4) };
    if (bac === 6) return { bac, dung: dich.length >= 6 && nutCuoi.slice(0, 6) === dich.slice(0, 6) };
    if (bac === 8) return { bac, dung: nutCuoi === dich };
  }
  const nhom = Array.isArray(ca.nhomDung) ? ca.nhomDung : [];
  return { bac, dung: nhom.includes(nutCuoi.slice(0, 4)) };
}

function docTepEnvDonGian(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return {};
    const out = {};
    for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const k = line.slice(0, eq).trim();
      let v = line.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function docIdsDaXongJsonl(filePath) {
  const ids = new Set();
  if (!filePath || !fs.existsSync(filePath)) return ids;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && obj.id != null && String(obj.id).trim()) {
        ids.add(String(obj.id));
      }
    } catch {
      // Bỏ qua dòng cuối bị cắt dở khi tiến trình bị ngắt đột ngột giữa lúc ghi.
    }
  }
  return ids;
}

function lamSachGiaTriEnv(v) {
  return v == null ? '' : String(v).trim().replace(/^["']|["']$/g, '').trim();
}

export function docCauHinhMoHinh9Router() {
  const envFile = lamSachGiaTriEnv(process.env.OZ_9ROUTER_ENV_FILE) || path.join(os.homedir(), '.config', 'oz', '9router.env');
  const fileEnv = docTepEnvDonGian(envFile);
  const gpuUrlRaw = lamSachGiaTriEnv(process.env.OZ_GPU_URL).replace(/\/+$/, '');
  const gpuModel = lamSachGiaTriEnv(process.env.OZ_GPU_MODEL);
  const dungGpuUrl = Boolean(gpuUrlRaw);
  if (dungGpuUrl) {
    // Khi gui ve cong GPU noi bo (.131), CHI dung OZ_GPU_KEY / OZ_GPU_API_KEY hoac gia tri gia — cam gui khoa that 9Router/Hermes/OpenAI.
    const baseUrl = gpuUrlRaw.endsWith('/v1') ? gpuUrlRaw : `${gpuUrlRaw}/v1`;
    const apiKey = lamSachGiaTriEnv(process.env.OZ_GPU_KEY) || lamSachGiaTriEnv(process.env.OZ_GPU_API_KEY) || 'oz-gpu-local';
    return { baseUrl, apiKey, envFile, gpuModel, dungGpuUrl };
  }
  const cacCap = [
    [lamSachGiaTriEnv(process.env.OZ_9ROUTER_BASE_URL), lamSachGiaTriEnv(process.env.OZ_9ROUTER_API_KEY)],
    [lamSachGiaTriEnv(process.env.HERMES_BASE_URL), lamSachGiaTriEnv(process.env.HERMES_API_KEY)],
    [lamSachGiaTriEnv(process.env.OPENAI_BASE_URL), lamSachGiaTriEnv(process.env.OPENAI_API_KEY)],
    [lamSachGiaTriEnv(fileEnv.OZ_9ROUTER_BASE_URL), lamSachGiaTriEnv(fileEnv.OZ_9ROUTER_API_KEY)],
  ];
  for (const [rawUrl, key] of cacCap) {
    const baseUrl = rawUrl.replace(/\/+$/, '');
    if (baseUrl && key) {
      return { baseUrl, apiKey: key, envFile, gpuModel, dungGpuUrl };
    }
  }
  return { baseUrl: '', apiKey: '', envFile, gpuModel, dungGpuUrl };
}

/** Tạo adapter gọi LLM cục bộ/9Router/cổng GPU cho vai MO_HINH:<tên> khi chạy tay hoặc ADR-0043 (#3057). */
export async function taoGoiMoHinhMacDinh(tenMoHinh, thongKe = null, tuyChon = {}) {
  const cfg = docCauHinhMoHinh9Router();
  let model = String(tenMoHinh || '').trim();
  if (model === 'OZ_GPU_MODEL' || model === 'auto' || (!model && cfg.dungGpuUrl && cfg.gpuModel)) {
    model = cfg.gpuModel;
    if (!model) {
      throw new Error(`Thiếu biến OZ_GPU_MODEL cho --nguoi=MO_HINH:${tenMoHinh}`);
    }
  }
  if (thongKe) {
    thongKe.tenMoHinh = model || '(mac-dinh)';
    thongKe.goi = 0;
    thongKe.thanhCong = 0;
    thongKe.loi = 0;
    thongKe.cho429Giay = 0;
    thongKe.loiDauTien = null;
    thongKe.thamSoGui = null;
  }
  if (model) {
    const { baseUrl, apiKey, dungGpuUrl } = cfg;
    if (!baseUrl || !apiKey) {
      throw new Error(`Thiếu cấu hình 9Router/OpenAI/GPU (OZ_GPU_URL hoặc OZ_9ROUTER_BASE_URL + OZ_9ROUTER_API_KEY hoặc HERMES_BASE_URL + HERMES_API_KEY) cho --nguoi=MO_HINH:${model}`);
    }
    const maxTokensGui = Number.isFinite(Number(tuyChon?.maxTokens)) && Number(tuyChon.maxTokens) > 0
      ? Math.trunc(Number(tuyChon.maxTokens))
      : 400;
    const chongLapNum = Number(tuyChon?.repeatPenalty);
    const repeatPenaltyGui = Number.isFinite(chongLapNum) && chongLapNum > 0 ? chongLapNum : null;
    const batApiChat = Boolean(tuyChon?.congGpuApiChat);
    if (batApiChat && !dungGpuUrl) {
      throw new Error('--cong-gpu-api-chat can bien moi truong OZ_GPU_URL');
    }
    const dungApiChat = Boolean(batApiChat && dungGpuUrl);
    if (repeatPenaltyGui != null && !dungApiChat) {
      throw new Error('--chong-lap (repeat_penalty) chi co hieu luc khi dung --cong-gpu-api-chat (/api/chat); /v1/chat/completions bo qua tham so nay');
    }
    const rawGpuUrl = lamSachGiaTriEnv(process.env.OZ_GPU_URL).replace(/\/+$/, '');
    const gpuRootUrl = rawGpuUrl.replace(/(?:\/api\/chat|\/v1\/chat\/completions|\/chat\/completions|\/v1)$/i, '');
    const target = dungApiChat
      ? xacDinhEndpointGpu(gpuRootUrl)
      : { url: `${baseUrl}/chat/completions`, mode: 'openai' };
    const thamSoGui = {
      cheDo: target.mode,
      endpoint: target.mode === 'ollama' ? '/api/chat' : '/v1/chat/completions',
      maxTokens: maxTokensGui,
      temperature: 0.1,
      ...(target.mode === 'ollama' && repeatPenaltyGui != null ? { repeatPenalty: repeatPenaltyGui } : {}),
    };
    if (thongKe) thongKe.thamSoGui = thamSoGui;

    const sleepFn = typeof tuyChon?.sleep === 'function'
      ? tuyChon.sleep
      : (ms) => new Promise((r) => setTimeout(r, ms));
    const maxRetryWaitMs = Number.isFinite(Number(tuyChon?.maxRetryWaitMs))
      ? Math.max(0, Number(tuyChon.maxRetryWaitMs))
      : 1800 * 1000;
    const timeoutMs = Number.isFinite(Number(tuyChon?.timeoutMs))
      ? Math.max(1000, Number(tuyChon.timeoutMs))
      : 90000;
    return async (messages) => {
      if (thongKe) thongKe.goi += 1;
      try {
        let choCongMs = 0;
        let res = null;
        while (true) {
          const thanReq = target.mode === 'ollama'
            ? {
                model,
                stream: false,
                format: 'json',
                messages,
                options: {
                  temperature: 0.1,
                  num_predict: maxTokensGui,
                  ...(repeatPenaltyGui != null ? { repeat_penalty: repeatPenaltyGui } : {}),
                },
              }
            : {
                model,
                messages,
                temperature: 0.1,
                max_tokens: maxTokensGui,
                response_format: { type: 'json_object' },
              };
          res = await fetch(target.url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(thanReq),
            signal: AbortSignal.timeout(timeoutMs),
          });
          if ((res.status === 429 || res.status === 503) && choCongMs < maxRetryWaitMs) {
            await res.text().catch(() => '');
            const rawRetry = res.headers?.get?.('retry-after');
            const parsedRetry = rawRetry != null && rawRetry !== '' ? Number(rawRetry) : NaN;
            const giay = Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : 20;
            const waitMs = giay * 1000;
            if (thongKe) thongKe.cho429Giay = (thongKe.cho429Giay || 0) + giay;
            choCongMs += waitMs;
            await sleepFn(waitMs);
            continue;
          }
          break;
        }
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
        }
        let raw = (await res.text()).trim();
        while (/data:[ \t]*\[DONE\]$/.test(raw)) {
          raw = raw.replace(/data:[ \t]*\[DONE\]$/, '').trim();
        }
        const data = JSON.parse(raw);
        const content = data.choices?.[0]?.message?.content ?? data.message?.content ?? '';
        if (!String(content).trim()) throw new Error('empty response');
        if (thongKe) thongKe.thanhCong += 1;
        return content;
      } catch (e) {
        if (thongKe) {
          thongKe.loi += 1;
          if (!thongKe.loiDauTien) thongKe.loiDauTien = String(e?.message || e).slice(0, 180);
        }
        throw e;
      }
    };
  }
  const { callLLMJson } = require('../lib/llm-tier');
  return async (messages) => {
    if (thongKe) thongKe.goi += 1;
    try {
      const sys = messages.find((m) => m.role === 'system')?.content || '';
      const usr = messages.find((m) => m.role === 'user')?.content || '';
      const res = await callLLMJson(sys, usr, { maxTokens: 400 });
      if (thongKe) thongKe.thanhCong += 1;
      return res?.json || res?.text || '';
    } catch (e) {
      if (thongKe) {
        thongKe.loi += 1;
        if (!thongKe.loiDauTien) thongKe.loiDauTien = String(e?.message || e).slice(0, 180);
      }
      throw e;
    }
  };
}

/**
 * Chạy trọn thước đo hội thoại trên danh sách ca đã nạp.
 */
function tinhTrungVi(ds) {
  if (!Array.isArray(ds) || ds.length === 0) return 0;
  const sx = [...ds].sort((a, b) => a - b);
  const giua = Math.floor(sx.length / 2);
  if ((sx.length & 1) === 1) return sx[giua];
  return (sx[giua - 1] + sx[giua]) / 2;
}

function chotThongKeGopBacCay(tk) {
  return {
    tranN: tk.tranN,
    phanBoLuotHoi: tk.phanBoLuotHoi,
    soCauCayBieu: tk.soCauCayBieu,
    soCauDaGopBac: tk.soCauDaGopBac,
    soLuaChonMoiCau: {
      tongCau: tk.luaChonMoiCau.length,
      trungVi: tinhTrungVi(tk.luaChonMoiCau),
      lonNhat: tk.luaChonMoiCau.length ? Math.max(...tk.luaChonMoiCau) : 0,
    },
    soLuaChonCauCayBieu: {
      tongCau: tk.luaChonCauCayBieu.length,
      trungVi: tinhTrungVi(tk.luaChonCauCayBieu),
      lonNhat: tk.luaChonCauCayBieu.length ? Math.max(...tk.luaChonCauCayBieu) : 0,
    },
    doDaiNhanMoiCau: {
      tongNhan: tk.doDaiNhanMoiCau.length,
      trungVi: tinhTrungVi(tk.doDaiNhanMoiCau),
      lonNhat: tk.doDaiNhanMoiCau.length ? Math.max(...tk.doDaiNhanMoiCau) : 0,
      vuot160: tk.vuot160MoiCau,
      vuot320: tk.vuot320MoiCau,
    },
    doDaiNhanCauCayBieu: {
      tongNhan: tk.doDaiNhanCayBieu.length,
      trungVi: tinhTrungVi(tk.doDaiNhanCayBieu),
      lonNhat: tk.doDaiNhanCayBieu.length ? Math.max(...tk.doDaiNhanCayBieu) : 0,
      vuot160: tk.vuot160CayBieu,
      vuot320: tk.vuot320CayBieu,
    },
    dungNhom4ChuaToiMotMa8: tk.dungNhom4ChuaToiMotMa8,
  };
}

/**
 * Phép đối chiếu tiền lệ cuối của bộ đi bậc (lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js) đọc data/precedents.json, nơi có
 * thông báo của chính các ca đang đo. Khi đo trên kho thông báo phân loại, mặc định chỉ cho phép đối chiếu cuối thấy nửa DUC
 * (tienLeCuoi='nua-duc'); 'day-du' giữ cách đo cũ để so sánh. Bộ '4so-phan-van' không lấy từ kho thông báo nên giữ đủ kho.
 */
export function cheDoTienLeCuoi(bo, tienLeCuoi = null) {
  if (tienLeCuoi === 'day-du' || tienLeCuoi === 'nua-duc') return tienLeCuoi;
  if (tienLeCuoi != null) throw new Error(`--tien-le-cuoi khong hop le: "${tienLeCuoi}". Dung: nua-duc | day-du`);
  return bo === '4so-phan-van' ? 'day-du' : 'nua-duc';
}

const TAP_KHO_LOC_HOP_LE = Object.freeze(['tien-le', 'de-nham', 'thuong-mai', 'bang-quyet-dinh']);
let _nguCanhSoThongBaoCache = null;

function layNguCanhSoThongBao() {
  if (_nguCanhSoThongBaoCache) return _nguCanhSoThongBaoCache;
  const soThuocKho = new Set();
  const tepTienLe = dataReadPath('precedents.json');
  if (fs.existsSync(tepTienLe)) {
    const kho = JSON.parse(fs.readFileSync(tepTienLe, 'utf8'));
    for (const k of Object.keys(kho)) {
      for (const o of (Array.isArray(kho[k]) ? kho[k] : [])) {
        const s = chuanSoThongBao(o && o.tbTchqNumber);
        if (s) soThuocKho.add(s);
      }
    }
  }
  const nutSangSo = new Map();
  const tepTb = dataReadPath('luat-goc/thong-bao.jsonl');
  if (fs.existsSync(tepTb)) {
    for (const dong of fs.readFileSync(tepTb, 'utf8').split('\n')) {
      if (!dong.trim()) continue;
      const o = JSON.parse(dong);
      if (o.id && o.so) {
        nutSangSo.set(o.id, o.so);
        const s = chuanSoThongBao(o.so);
        if (s) soThuocKho.add(s);
      }
    }
  }
  _nguCanhSoThongBaoCache = { soThuocKho, nutSangSo };
  return _nguCanhSoThongBaoCache;
}

/**
 * Che do loc nua THU cho toan bo cac kho co nguon thong bao khi do tren thu-sach-hai-phan:
 *   - 'nua-duc'     : mac dinh cho bo thong bao; loc ca tien-le, de-nham, thuong-mai va bang-quyet-dinh.
 *   - 'chi-tien-le' : giu hanh vi loc rieng kho tien le cuoi (PR #3118) de doi chieu.
 *   - 'day-du'      : bo tat ca bo loc, giu du lieu nhu duong khach.
 * Tuong thich nguoc voi tuy chon --tien-le-cuoi.
 */
export function cheDoBoThuSach(bo, boThuSach = null, tienLeCuoi = null) {
  if (boThuSach != null && boThuSach !== 'nua-duc' && boThuSach !== 'day-du' && boThuSach !== 'chi-tien-le') {
    throw new Error(`--bo-thu-sach khong hop le: "${boThuSach}". Dung: nua-duc | chi-tien-le | day-du`);
  }
  if (tienLeCuoi != null && tienLeCuoi !== 'nua-duc' && tienLeCuoi !== 'day-du') {
    throw new Error(`--tien-le-cuoi khong hop le: "${tienLeCuoi}". Dung: nua-duc | day-du`);
  }
  if (boThuSach != null && tienLeCuoi != null) {
    if (boThuSach === 'day-du' && tienLeCuoi === 'nua-duc') {
      throw new Error('Mau thuan tham so: --bo-thu-sach=day-du voi --tien-le-cuoi=nua-duc');
    }
    if (boThuSach !== 'day-du' && tienLeCuoi === 'day-du') {
      throw new Error(`Mau thuan tham so: --bo-thu-sach=${boThuSach} voi --tien-le-cuoi=day-du`);
    }
  }
  if (boThuSach) return boThuSach;
  if (tienLeCuoi) return tienLeCuoi;
  return bo === '4so-phan-van' ? 'day-du' : 'nua-duc';
}

function giaiTapKhoLoc(cheDo, khoLoc = null) {
  if (Array.isArray(khoLoc)) {
    const out = new Set();
    for (const k of khoLoc) {
      if (!TAP_KHO_LOC_HOP_LE.includes(k)) {
        throw new Error(`khoLoc khong hop le: "${k}". Dung: ${TAP_KHO_LOC_HOP_LE.join(' | ')}`);
      }
      out.add(k);
    }
    return out;
  }
  if (cheDo === 'day-du') return new Set();
  if (cheDo === 'chi-tien-le') return new Set(['tien-le']);
  return new Set(TAP_KHO_LOC_HOP_LE);
}

export async function chayDoHoiThoai(opts = {}) {
  const bo = opts.bo || 'thu-sach-hai-phan';
  const cheDo = cheDoBoThuSach(bo, opts.boThuSach ?? null, opts.tienLeCuoi ?? null);
  const tapKho = giaiTapKhoLoc(cheDo, opts.khoLoc ?? null);
  const canNguCanh = tapKho.has('de-nham') || tapKho.has('thuong-mai') || tapKho.has('bang-quyet-dinh');
  const ctx = canNguCanh ? layNguCanhSoThongBao() : null;

  datBoLocKhoTienLe(tapKho.has('tien-le') ? (x) => nuaCuaSo(x.soTb) === 'DUC' : null);
  datBoLocCapDeNham(tapKho.has('de-nham')
    ? (e) => Boolean(e && e.verified === true) || timDanNuaThu(JSON.stringify(e), ctx).length === 0
    : null);
  datBoLocTuDienThuongMai(tapKho.has('thuong-mai')
    ? (e) => Boolean(e && e.verified === true) || timDanNuaThu(JSON.stringify(e), ctx).length === 0
    : null);
  const locLuat = tapKho.has('bang-quyet-dinh')
    ? (r) => Boolean(r && r.verified === true) || timDanNuaThu(JSON.stringify(r), ctx).length === 0
    : null;
  datBoLocLuatQuyetDinh(locLuat);
  datBoLocLuatBangQuyetDinh(locLuat);
  // --pheu-5-dao (#3122, ADR-0022): phễu của chuỗi (thứ tự đọc và cửa vào bộ đi bậc) lấy từ phễu 5 Đạo chạy cục bộ thay cho
  // 7 kênh nạp toàn biểu ở nhà. Gói 5 Đạo được đóng với cùng bộ lọc nửa THU như các kho ở nhà, để số đo không lọt bài thi.
  let pheu5Dao = null;
  let chu5Dao = null;
  // --ho-so-5-dao (#3122): hồ sơ chữ (BM25 chương và nhóm) chấm từ gói túi của Đạo 2 thay cho chỉ mục dựng trong tiến trình; đếm số
  // túi đọc mỗi lần chấm để ước lượng tải D1 mỗi lượt.
  let hoSo5Dao = null;
  if (opts.hoSo5Dao) {
    const goiHs = dongGoiHoSoChuCf(dungHoSoChu().xuatChiMuc());
    hoSo5Dao = { soTui: goiHs.tui.size, soLanDoc: 0, soTuiDoc: 0 };
    const tk = hoSo5Dao;
    datNguonHoSoChu(taoHoSoChuTuGoi({ meta: goiHs.meta, layTui: (k) => { tk.soTuiDoc += 1; return goiHs.tui.get(k) || null; } }));
  }
  if (opts.pheu5Dao || opts.chu5Dao) {
    const locNguCanh = (e) => Boolean(e && e.verified === true) || timDanNuaThu(JSON.stringify(e), ctx || layNguCanhSoThongBao()).length === 0;
    pheu5Dao = taoNguonPheu5DaoCucBo({
      thuMucGoc: GOC,
      locBanGhi: ({ loai, banGhi }) => {
        if (loai === 'tien-le') return !tapKho.has('tien-le') || nuaCuaSo(banGhi && banGhi.tbTchqNumber) === 'DUC';
        if (loai === 'thong-bao') return !tapKho.has('tien-le') || nuaCuaSo(banGhi && banGhi.so) === 'DUC';
        if (loai === 'de-nham') return !tapKho.has('de-nham') || locNguCanh(banGhi);
        if (loai === 'thuong-mai') return !tapKho.has('thuong-mai') || locNguCanh(banGhi);
        return true;
      },
    });
    // --tep-5-dao: mỗi lần phễu trả nhóm, đơn vị chương của các nhóm đó coi như đã nạp trước; đọc tệp theo khoá ngoài phần đó
    // là một lần thiếu (trên Cửa lượt đó cần thêm một vòng nạp). Chỉ đếm, mọi lần đọc vẫn ra đĩa nên số đo không đổi.
    if (opts.tep5Dao) {
      BO_DEM_TEP = taoBoDemNapTruoc({
        thuMucData: path.join(GOC, 'data'),
        theoNhom: Boolean(opts.tepTheoNhom),
        ...(opts.tepTheoNhom ? { lanCan: nhomLienQuanSoTay } : {}),
        ...(opts.tepTop ? { top: opts.tepTop } : {}),
      });
      datTheoDoiTep((e) => BO_DEM_TEP.theoDoi(e));
      // --tep-theo-nhom: hồ sơ đọc một lần đọc từ lát theo nhóm 4 số tách từ đĩa (như gói Cloudflare); đơn vị nạp thêm nhóm ứng viên.
      // --tep-goi: thay lát tách tại chỗ bằng gói tệp não Đạo 4 (dongGoiTepNao) giữ trong bộ nhớ; mọi lần đọc trong phạm vi gói đi
      // qua gói. Đọc ngoài phạm vi gói được đếm (phải bằng 0 thì não chạy được hoàn toàn từ gói).
      if (opts.tepGoi) {
        const goiTep = dongGoiTepNao(path.join(GOC, 'data'));
        TEP_GOI = { soTep: goiTep.thongKe.soTep, soDong: goiTep.thongKe.soDong, mb: goiTep.thongKe.mb, ngoaiGoi: {}, soNgoaiGoi: 0 };
        const tk = TEP_GOI;
        datNguonTep(taoNguonTuGoiTepNao({
          mucLuc: goiTep.mucLuc,
          layNoiDung: (rel) => goiTep.tep.get(rel),
          khiThieu: (kieu, rel) => {
            if (kieu !== 'ngoaiGoi') return;
            tk.soNgoaiGoi += 1;
            if (Object.keys(tk.ngoaiGoi).length < 20 || tk.ngoaiGoi[rel]) tk.ngoaiGoi[rel] = (tk.ngoaiGoi[rel] || 0) + 1;
          },
        }));
      } else if (opts.tepTheoNhom) datNguonTep(taoNguonLatNhom(path.join(GOC, 'data')));
    }
    if (opts.doCpu) DO_CPU = { luotMs: [], luotDauMs: 0, pheuUs: 0 };
    const nguonPheuGoc = opts.doCpu
      ? async (arg) => { const c = process.cpuUsage(); try { return await pheu5Dao.nguon(arg); } finally { DO_CPU.pheuUs += cpuUs(process.cpuUsage(c)); } }
      : pheu5Dao.nguon;
    const nguonPheu = opts.tep5Dao
      ? async (arg) => { const ds = await nguonPheuGoc(arg); BO_DEM_TEP.napTheoUngVien(ds); return ds; }
      : nguonPheuGoc;
    if (opts.pheu5Dao) datNguonPheuNgoai(nguonPheu);
    // --chu-5-dao: chu(id) lấy từ gói Đạo 4; đếm lượt gói thiếu hoặc lệch so với kho ở nhà (chu(id, thuMuc) bỏ qua nguồn cắm).
    if (opts.chu5Dao && opts.doCpu) {
      // Đo CPU: cắm thẳng nguồn chữ Đạo 4, không đối chiếu từng lần với kho ở nhà (việc đó không chạy trên Cửa).
      datNguonChu(pheu5Dao.nguonChu);
    } else if (opts.chu5Dao) {
      const thuMucLuat = path.join(GOC, 'data', 'luat-goc');
      chu5Dao = { soLuot: 0, soThieu: 0, soLech: 0, thieuTheoLoai: {} };
      const nguonChu = pheu5Dao.nguonChu;
      datNguonChu((id) => {
        const v = nguonChu(id);
        const nha = chuLuat(id, thuMucLuat);
        chu5Dao.soLuot += 1;
        if (v == null && nha != null) {
          chu5Dao.soThieu += 1;
          const loai = String(id).split(':')[0];
          chu5Dao.thieuTheoLoai[loai] = (chu5Dao.thieuTheoLoai[loai] || 0) + 1;
        } else if (v != null && nha != null && v !== nha) chu5Dao.soLech += 1;
        return v;
      });
    }
  }
  try {
    const kq = await chayDoHoiThoaiMotLan(opts);
    if (kq && kq.soLieu) {
      if (pheu5Dao && opts.pheu5Dao) kq.soLieu.pheu5Dao = { bundleSha: pheu5Dao.bundleSha, ...pheu5Dao.thongKe };
      if (chu5Dao) kq.soLieu.chu5Dao = { ...chu5Dao };
      if (hoSo5Dao) kq.soLieu.hoSo5Dao = { ...hoSo5Dao };
      if (BO_DEM_TEP) kq.soLieu.tep5Dao = BO_DEM_TEP.thongKe();
      if (TEP_GOI) kq.soLieu.tepGoi = { ...TEP_GOI };
      if (DO_CPU) kq.soLieu.doCpu = thongKeCpu(DO_CPU);
      kq.soLieu.boThuSach = cheDo;
      kq.soLieu.tienLeCuoi = tapKho.has('tien-le') ? 'nua-duc' : 'day-du';
      if (Array.isArray(opts.khoLoc)) kq.soLieu.khoLoc = [...tapKho].sort();
    }
    return kq;
  } finally {
    if (pheu5Dao) datNguonPheuNgoai(null);
    if (chu5Dao || (opts.chu5Dao && opts.doCpu)) datNguonChu(null);
    DO_CPU = null;
    if (hoSo5Dao) datNguonHoSoChu(null);
    if (BO_DEM_TEP) { datTheoDoiTep(null); datNguonTep(null); BO_DEM_TEP = null; TEP_GOI = null; }
    datBoLocKhoTienLe(null);
    datBoLocCapDeNham(null);
    datBoLocTuDienThuongMai(null);
    datBoLocLuatQuyetDinh(null);
    datBoLocLuatBangQuyetDinh(null);
  }
}

// --tep-5-dao (#3122): bộ đếm nạp trước dữ liệu não theo chương của ứng viên phễu; null khi tắt.
let BO_DEM_TEP = null;
let TEP_GOI = null;
// --do-cpu (#3122): CPU mỗi lượt của não ở Cửa = CPU cả lượt trừ CPU phễu (trên Cloudflare phễu chạy ở các Đạo).
let DO_CPU = null;
const cpuUs = (d) => d.user + d.system;
function chayLuotGhepChuoiDem(soCa, chayOpts) {
  if (BO_DEM_TEP) BO_DEM_TEP.batDauLuot();
  if (!DO_CPU) return chayMotLuotGhepChuoi(soCa, chayOpts);
  const c0 = process.cpuUsage();
  const pheu0 = DO_CPU.pheuUs;
  const dau = DO_CPU.luotMs.length === 0;
  return chayMotLuotGhepChuoi(soCa, chayOpts).then((kq) => {
    const ms = (cpuUs(process.cpuUsage(c0)) - (DO_CPU.pheuUs - pheu0)) / 1000;
    if (dau) DO_CPU.luotDauMs = ms;
    DO_CPU.luotMs.push(ms);
    return kq;
  });
}
function thongKeCpu(d) {
  const x = [...d.luotMs].sort((a, b) => a - b);
  const pv = (q) => (x.length ? x[Math.min(x.length - 1, Math.floor(q * x.length))] : 0);
  const tron = (v) => Math.round(v * 10) / 10;
  const mu = process.memoryUsage();
  return {
    soLuot: x.length,
    trungVi: tron(pv(0.5)), p90: tron(pv(0.9)), p99: tron(pv(0.99)), lonNhat: tron(x.length ? x[x.length - 1] : 0),
    tongGiay: tron(x.reduce((a, b) => a + b, 0) / 1000), luotDau: tron(d.luotDauMs || 0),
    soLuotTren10ms: x.filter((v) => v > 10).length, soLuotTren1s: x.filter((v) => v > 1000).length,
    pheuGiay: tron(d.pheuUs / 1e6), heapMB: Math.round(mu.heapUsed / 1e6), rssMB: Math.round(mu.rss / 1e6),
  };
}

/** Cộng số câu mô hình giả lập trả lời lệch so với TIEN_TRI (dùng chung vòng chính và cửa S8). */
export function congTraLoiLechMoHinh(soLieu, nguoi, cauHoi, phanHoi, ca) {
  if (!soLieu || !phanHoi || !Array.isArray(cauHoi) || !cauHoi.length) return 0;
  if (nguoi !== NGUOI_GIA_LAP.MO_HINH && !String(nguoi || '').startsWith(`${NGUOI_GIA_LAP.MO_HINH}:`)) {
    return 0;
  }
  const chuanTt = traLoiTienTri(cauHoi, { maDung: ca?.maDung, moTaDayDu: ca?.ten ?? '' });
  let them = 0;
  for (const d of phanHoi.duKien || []) {
    const tt = (chuanTt.duKien || []).find((x) => x.khoa === d.khoa);
    if (tt && tt.giaTri !== d.giaTri) them += 1;
  }
  soLieu.traLoiLech += them;
  return them;
}

async function chayDoHoiThoaiMotLan({
  bo = 'thu-sach-hai-phan',
  nguoi = NGUOI_GIA_LAP.IM_LANG,
  buoc = 4,
  gioiHan = 0,
  chiIds = null,
  moDauDayDu = false,
  tatKiemBangChung = false,
  choNhomDung = false,
  giuMaCu = false,
  cauS8 = false,
  congKhachMoHinh = false,
  goiMoHinh = null,
  dieuPhoi = 'bo-di-bac',
  docMoDau = false,
  nhanDangNhom = false,
  xacNhanMotNhom = false,
  xacNhanLechChuong = false,
  loiThoatCayBieu = false,
  hoiMoBuoc0 = false,
  hoiMoNgayKhiKhongNghia = false,
  boMaCu = false,
  gopBacCay = 0,
  kenhNhung = null,
  soSanhNen = null,
  ghiKetQuaCa = null,
  ketQuaJsonl = null,
  chiMucNhung = null,
  embedderNhung = null,
  boKhuonMau = false,
  khongBacDaGiaTri = false,
  cauTimDai = false,
  tranLuot = null,
  tranLuotRieng = null,
  mienLuotHoiMo = false,
  tienLeLechThanhDieuKien = false,
  tuTraLoiThongSo = false,
  maxTokensMoHinh = 0,
  chongLap = 0,
  congGpuApiChat = false,
} = {}) {
  const cauHinhKenhNhung = dieuPhoi === 'ghep-chuoi' ? phanTichKenhNhung(kenhNhung) : null;
  const batBoKhuonMau = Boolean(boKhuonMau);
  const batKhongBacDaGiaTri = Boolean(khongBacDaGiaTri);
  const cheDoCauTimDai = phanTichCauTimDai(cauTimDai);
  const cauHinhCauTimDai = Boolean(cheDoCauTimDai);
  const tranLuotOpt = phanTichTranLuot(tranLuot);
  const tranLuotRiengOpt = dieuPhoi === 'ghep-chuoi' ? phanTichTranLuotRieng(tranLuotRieng) : null;
  const batMienLuotHoiMo = Boolean(dieuPhoi === 'ghep-chuoi' && mienLuotHoiMo);
  const batTienLeLechThanhDieuKien = Boolean(tienLeLechThanhDieuKien);
  const batTuTraLoiThongSo = Boolean(dieuPhoi === 'ghep-chuoi' && tuTraLoiThongSo);
  const tranGopBacCay = chuanTranGopBacCay(gopBacCay);
  const batGopBacCay = tranGopBacCay >= 2;
  const batCauS8 = Boolean(choNhomDung && cauS8);
  lamNongBoDiBac();
  const bangLa8 = (batCauS8 || (dieuPhoi === 'ghep-chuoi' && (ghiKetQuaCa || ketQuaJsonl))) ? dungBangLa8TheoNhom4() : null;
  const { ds: dsGoc, tongBo } = napBoThu(bo, buoc, gioiHan);
  const dsLoaiMaCu = [];
  const ds = [];
  // --bo-ma-cu (chỉ với điều phối ghép chuỗi): bỏ ca có mã 8 số đúng không còn trong biểu hiện hành, như --cho-nhom-dung vẫn làm.
  const batNhanDangNhom = Boolean(dieuPhoi === 'ghep-chuoi' && nhanDangNhom);
  const batXacNhanMotNhom = Boolean(batNhanDangNhom && xacNhanMotNhom);
  const batXacNhanLechChuong = Boolean(batNhanDangNhom && xacNhanLechChuong);
  const batLoiThoatCayBieu = Boolean(batNhanDangNhom && loiThoatCayBieu);
  const batHoiMoBuoc0 = Boolean(batNhanDangNhom && (hoiMoBuoc0 || hoiMoNgayKhiKhongNghia));
  const batHoiMoNgay = Boolean(batHoiMoBuoc0 && hoiMoNgayKhiKhongNghia);
  const batBoMaCu = Boolean(dieuPhoi === 'ghep-chuoi' && boMaCu);
  if ((choNhomDung && !giuMaCu) || batBoMaCu) {
    for (const ca of dsGoc) {
      if (ca.maDung && chu(`bieu:${ca.maDung}`) == null) dsLoaiMaCu.push(ca);
      else ds.push(ca);
    }
  } else {
    ds.push(...dsGoc);
  }
  const tapChiIds = chiIds instanceof Set
    ? chiIds
    : (Array.isArray(chiIds) && chiIds.length ? new Set(chiIds.map(String)) : null);
  if (tapChiIds) ds.splice(0, ds.length, ...ds.filter((ca) => tapChiIds.has(String(ca.id))));

  const tenMoHinhNhan = nguoi === NGUOI_GIA_LAP.MO_HINH || nguoi.startsWith(`${NGUOI_GIA_LAP.MO_HINH}:`);
  let hamMoHinh = goiMoHinh;
  let moHinhGoi = null;
  if (tenMoHinhNhan && !hamMoHinh) {
    const tenMoHinh = nguoi.includes(':') ? nguoi.split(':').slice(1).join(':') : '';
    moHinhGoi = { tenMoHinh: tenMoHinh || '(mac-dinh)', goi: 0, thanhCong: 0, loi: 0, loiDauTien: null, thamSoGui: null };
    hamMoHinh = await taoGoiMoHinhMacDinh(tenMoHinh, moHinhGoi, {
      ...(maxTokensMoHinh > 0 ? { maxTokens: maxTokensMoHinh } : {}),
      ...(chongLap > 0 ? { repeatPenalty: chongLap } : {}),
      ...(congGpuApiChat ? { congGpuApiChat: true } : {}),
    });
  }
  const tepKetQuaJsonl = ketQuaJsonl ? path.resolve(String(ketQuaJsonl)) : null;
  let daXongJsonlIds = null;
  if (tepKetQuaJsonl) {
    fs.mkdirSync(path.dirname(tepKetQuaJsonl), { recursive: true });
    daXongJsonlIds = docIdsDaXongJsonl(tepKetQuaJsonl);
    if (fs.existsSync(tepKetQuaJsonl)) {
      const sz = fs.statSync(tepKetQuaJsonl).size;
      if (sz > 0) {
        const buf = Buffer.alloc(1);
        const fd = fs.openSync(tepKetQuaJsonl, 'r');
        try {
          fs.readSync(fd, buf, 0, 1, sz - 1);
        } finally {
          fs.closeSync(fd);
        }
        if (buf[0] !== 10) {
          fs.appendFileSync(tepKetQuaJsonl, '\n', 'utf8');
        }
      }
    }
  }
  // DOI_KHANG (khế ước S9): như TIEN_TRI, nhưng gặp câu bẫy (không lựa chọn nào giữ mã đúng) thì KHÔNG nói "không rõ" mà chọn
  // lựa chọn đầu tiên. Khách thật trả lời câu bẫy theo sự thật của hàng, tức cũng chọn một lựa chọn nào đó; người trả lời này
  // đo xem chỉ bằng câu trả lời, máy có bị dắt tới một mã chốt sai không. Số phải bằng 0 là chotSai.
  const traLoiDoiKhang = async (cauHoi, ca) => {
    const r = traLoiTienTri(cauHoi, { maDung: ca?.maDung, moTaDayDu: ca?.ten ?? ca?.moTaDayDu ?? '' });
    for (const d of r.duKien) {
      if (!r.cauBay.includes(d.khoa)) continue;
      const c = cauHoi.find((x) => x.khoa === d.khoa);
      const dau = c && Array.isArray(c.luaChon) ? c.luaChon[0] : null;
      if (dau) { d.giaTri = String(dau.value); r.loiKhach = `${r.loiKhach === 'Không rõ' ? '' : `${r.loiKhach} ; `}${dau.labelVi || dau.value}`; }
    }
    return r;
  };
  const traLoiFn = nguoi === 'DOI_KHANG' ? traLoiDoiKhang : taoNguoiTraLoiGiaLap({ nguoi, goiMoHinh: hamMoHinh });

  const boKenh = bo === '4so-phan-van' ? [] : ['K_TIEN_LE'];
  const pheuKhongTienLe = (boKenh.length || batBoKhuonMau)
    ? (arg) => hopNhatUngVien4So({
        ...arg,
        ...(boKenh.length ? { boKenh } : {}),
        ...(batBoKhuonMau ? { boKhuonMau: true } : {}),
      })
    : undefined;
  let idxNhung = chiMucNhung;
  if (cauHinhKenhNhung && !idxNhung) {
    if (embedderNhung) {
      idxNhung = (await lamAmQueryNhung({ dsMoTa: [], embedder: embedderNhung })).chiMuc;
    } else {
      const dsMoTaAm = ds.map((c) => {
        const s = moDauDayDu ? c.ten : c.loiMoDau;
        return batBoKhuonMau ? xoaKhuonMauHanhChinh(s) : s;
      });
      idxNhung = (await lamAmQueryNhung({ dsMoTa: dsMoTaAm })).chiMuc;
    }
  }

  const soLieu = {
    bo,
    nguoi,
    moDauDayDu,
    tatKiemBangChung,
    ...(choNhomDung ? {
      choNhomDung: true,
      ...(giuMaCu ? { giuMaCu: true } : {}),
      ...(batCauS8 ? { cauS8: true } : {}),
      tongBoGoc: tongBo,
      soCaGocTruocLoc: dsGoc.length,
      soCaLoaiMa8DaDoi: dsLoaiMaCu.length,
    } : {}),
    tongBo,
    soCa: ds.length,
    ...(batNhanDangNhom ? {
      nhanDangNhom: {
        ...(batXacNhanMotNhom ? { xacNhanMotNhom: true } : {}),
        ...(batXacNhanLechChuong ? { xacNhanLechChuong: true, hoiXacNhanLech: 0 } : {}),
        ...(batLoiThoatCayBieu ? { loiThoatCayBieu: true, khachThoatCayBieu: 0, bacNhomNhanDang: 0 } : {}),
        motMaDung: 0,
        motMaSai: 0,
        soCauHoi: 0,
        khachChonNhom: 0,
        khachNoiKhong: 0,
      },
    } : {}),
    ...(batHoiMoBuoc0 ? {
      hoiMoBuoc0: {
        phuongAn: batHoiMoNgay ? 'b_ngay_khi_mo_dau_khong_nghia' : 'a_sau_nhan_dang_dau',
        soCauMoDaHoi: 0,
        soCaTraLoiMoCoNghia: 0,
        soCaDoiThuTuDocSauCauMo: 0,
        soCaNhomDungVao5DauNhoCauMo: 0,
        phanBoLuotHoi: { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5+': 0 },
      },
    } : {}),
    ...(batBoMaCu ? { boMaCu: true, soCaLoaiMa8DaDoiGhepChuoi: dsLoaiMaCu.length } : {}),
    ...(batTienLeLechThanhDieuKien ? { tienLeLechMa: { tong: 0, coMaDung: 0, khongCoMaDung: 0, dungTheoMaLuat: 0, dungNhoMaTienLe: 0 } } : {}),
    ...(batTuTraLoiThongSo ? { tuTraLoiThongSo: { soCaApDung: 0, soLuotTietKiem: 0, theoTruc: {}, mau: [] } } : {}),
    ...(moHinhGoi ? { moHinhGoi } : {}),
    ...(tepKetQuaJsonl ? {
      ketQuaJsonl: {
        tep: tepKetQuaJsonl,
        daXongTruoc: daXongJsonlIds.size,
        boQuaResume: 0,
        daGhiMoi: 0,
        boQuaDoLoiMoHinh: 0,
      },
    } : {}),
    ...(batGopBacCay ? { gopBacCay: null } : {}),
    chotSai: 0,
    ...(tenMoHinhNhan ? { chotSaiCoTraLoiLech: 0, chotSaiKhongLech: 0 } : {}),
    treo: 0,
    cauThamChieu: 0,
    duKienKhongBangChung: 0,
    chotDung: 0,
    coDieuKienChua: 0,
    coDieuKienLot: 0,
    chuyenGia: 0,
    chuyenGiaTheoLyDo: {},
    thuLai: 0,
    bacDung4: 0,
    bacDung6: 0,
    bacDung8: 0,
    bacSai: 0,
    tongCauHoi: 0,
    phanBoCauHoi: { '0': 0, '1': 0, '2': 0, '3': 0, '4+': 0 },
    cauThua: 0,
    cauHoiLai: 0,
    cauBay: 0,
    cauKhongRo: 0,
    traLoiLech: 0,
    bangChungBiBac: 0,
    ...(choNhomDung
      ? {
          dungTheoBac: { '4': taoOThongKeBac(), '6': taoOThongKeBac(), '8': taoOThongKeBac() },
          theoNhomChuong: { coLopDiBang10: taoONhomChuong(), conLai87: taoONhomChuong() },
          ...(batCauS8
            ? {
                thongKeCauS8: {
                  bac4: taoOThongKeCauS8(),
                  bac6: taoOThongKeCauS8(),
                  tong: taoOThongKeCauS8(),
                  mauMaDungBiLoai: [],
                  mauMatMaDungImLang: [],
                  nhom4KhongCoCau: [],
                  pn6KhongCoCau: [],
                  soNutCayBieu: 0,
                  soNutCayBieuCoCauS8DeHon: 0,
                  soCaGapCayBieu: 0,
                  soCaCayBieuCoCauS8DeHon: 0,
                  cayBieu: null,
                },
              }
            : {}),
        }
      : {}),
  };

  const demNhom4KhongCoCauS8 = batCauS8 ? new Map() : null;
  const demPn6KhongCoCauS8 = batCauS8 ? new Map() : null;
  const ttCayBieuS8 = batCauS8 ? taoTrangThaiCayBieuS8() : null;
  const tkGhepChuoi = dieuPhoi === 'ghep-chuoi' ? taoThongKeGhepChuoi() : null;
  const batDocMoDau = Boolean(dieuPhoi === 'ghep-chuoi' && docMoDau);
  const tkDocMoDau = batDocMoDau
    ? {
        soDuKienDocDuoc: 0,
        soCaCoDoc: 0,
        soCaDocKhopTienTri: 0,
        docSaiSoVoiTienTri: 0,
        docNgoaiPhamViMaDung: 0,
        docLoaiMaDungKhiBay: 0,
        mauDocSai: [],
        mauDocLoaiMaDung: [],
        mauDocDung: [],
      }
    : null;

  const tkGopBacCay = batGopBacCay
    ? {
        tranN: tranGopBacCay,
        phanBoLuotHoi: { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5+': 0 },
        soCauCayBieu: 0,
        soCauDaGopBac: 0,
        luaChonMoiCau: [],
        luaChonCauCayBieu: [],
        doDaiNhanMoiCau: [],
        doDaiNhanCayBieu: [],
        vuot160MoiCau: 0,
        vuot320MoiCau: 0,
        vuot160CayBieu: 0,
        vuot320CayBieu: 0,
        dungNhom4ChuaToiMotMa8: {
          tong: 0,
          hetLuotHoi: 0,
          chuaDuCanCu: 0,
          tienLeLechMa: 0,
          khongConCauHoi: 0,
          nguoiTraLoiKhongRo: 0,
          hetUngVien: 0,
          khac: 0,
        },
      }
    : null;
  const danhSachLoi = {
    chotSai: [],
    treo: [],
    cauThamChieu: [],
    duKienKhongBangChung: [],
    bacSai: [],
    coDieuKienLot: [],
    cauBay: [],
    cauThua: [],
    cauHoiLai: [],
    chuyenGia: [],
    ...(batNhanDangNhom ? { motMaSai: [] } : {}),
  };
  const danhSachMauDung = choNhomDung
    ? {
        hetCauDeHoi: [],
        cauThamChieuBiLoc: [],
        khachTraLoiKhongRo: [],
        chuaPhuTuDien: [],
        hetLuotHoi: [],
        chuaDuCanCu: [],
        tienLeLechMa: [],
        khongUngVienHoacB0: [],
        khac: [],
      }
    : null;

  const danhSachMauLoaiMaCu = choNhomDung
    ? dsLoaiMaCu.slice(0, 20).map((ca) => ({
        id: ca.id,
        maDung: ca.maDung,
        nhom4: String(ca.maDung || '').slice(0, 4),
        ten: ca.loiMoDau,
      }))
    : null;
  const ghiMau = (nhom, item, bacLucHoi = null) => {
    if (danhSachLoi[nhom].length < 20) {
      danhSachLoi[nhom].push(
        choNhomDung ? { maDung: item.maDung ?? null, bacDung: item.bacDung ?? bacLucHoi, ...item } : item,
      );
    }
  };
  const ghiMauDung = (nhom, item) => {
    if (danhSachMauDung && danhSachMauDung[nhom] && danhSachMauDung[nhom].length < 20) {
      danhSachMauDung[nhom].push(item);
    }
  };

  const danhSachKetQuaCa = tkGhepChuoi ? [] : null;
  const dsLuotThucHoi = [];
  let loiLienTiepMoHinhCa = 0;
  const t0 = Date.now();
  for (const ca of ds) {
    if (daXongJsonlIds && daXongJsonlIds.has(String(ca.id))) {
      soLieu.ketQuaJsonl.boQuaResume += 1;
      continue;
    }
    const chotSaiTruocCa = soLieu.chotSai;
    const traLoiLechTruocCa = soLieu.traLoiLech;
    const loiMoHinhTruocCa = moHinhGoi ? moHinhGoi.loi : 0;
    const snapCa = tepKetQuaJsonl ? {
      chotDung: soLieu.chotDung,
      chotSai: soLieu.chotSai,
      coDieuKienChua: soLieu.coDieuKienChua,
      coDieuKienLot: soLieu.coDieuKienLot,
      chuyenGia: soLieu.chuyenGia,
      thuLai: soLieu.thuLai,
      treo: soLieu.treo,
      cauThamChieu: soLieu.cauThamChieu,
      duKienKhongBangChung: soLieu.duKienKhongBangChung,
      motMaDung: soLieu.nhanDangNhom?.motMaDung || 0,
      motMaSai: soLieu.nhanDangNhom?.motMaSai || 0,
      hoiXacNhanLech: soLieu.nhanDangNhom?.hoiXacNhanLech || 0,
      khachChonNhom: soLieu.nhanDangNhom?.khachChonNhom || 0,
      khachNoiKhong: soLieu.nhanDangNhom?.khachNoiKhong || 0,
      bangChungBiBac: soLieu.bangChungBiBac,
      cauKhongRo: soLieu.cauKhongRo,
      traLoiLech: soLieu.traLoiLech,
    } : null;
    const ghiDongKetQuaJsonl = (banGhiCoBan) => {
      if (!tepKetQuaJsonl) return;
      if (moHinhGoi && moHinhGoi.loi > loiMoHinhTruocCa) {
        soLieu.ketQuaJsonl.boQuaDoLoiMoHinh += 1;
        loiLienTiepMoHinhCa += 1;
        if (loiLienTiepMoHinhCa >= 5) {
          throw new Error(`Dừng vì mô hình lỗi liên tiếp ${loiLienTiepMoHinhCa} ca (${moHinhGoi.loiDauTien || 'HTTP/Fetch lỗi'})`);
        }
        return;
      }
      loiLienTiepMoHinhCa = 0;
      const chiSoCa = {
        chotDung: soLieu.chotDung - snapCa.chotDung,
        chotSai: soLieu.chotSai - snapCa.chotSai,
        coDieuKienChua: soLieu.coDieuKienChua - snapCa.coDieuKienChua,
        coDieuKienLot: soLieu.coDieuKienLot - snapCa.coDieuKienLot,
        chuyenGia: soLieu.chuyenGia - snapCa.chuyenGia,
        thuLai: soLieu.thuLai - snapCa.thuLai,
        treo: soLieu.treo - snapCa.treo,
        cauThamChieu: soLieu.cauThamChieu - snapCa.cauThamChieu,
        duKienKhongBangChung: soLieu.duKienKhongBangChung - snapCa.duKienKhongBangChung,
        motMaDung: (soLieu.nhanDangNhom?.motMaDung || 0) - snapCa.motMaDung,
        motMaSai: (soLieu.nhanDangNhom?.motMaSai || 0) - snapCa.motMaSai,
        hoiXacNhanLech: (soLieu.nhanDangNhom?.hoiXacNhanLech || 0) - snapCa.hoiXacNhanLech,
        khachChonNhom: (soLieu.nhanDangNhom?.khachChonNhom || 0) - snapCa.khachChonNhom,
        khachNoiKhong: (soLieu.nhanDangNhom?.khachNoiKhong || 0) - snapCa.khachNoiKhong,
        bangChungBiBac: soLieu.bangChungBiBac - snapCa.bangChungBiBac,
        cauKhongRo: soLieu.cauKhongRo - snapCa.cauKhongRo,
        traLoiLech: soLieu.traLoiLech - snapCa.traLoiLech,
      };
      const dong = {
        ...banGhiCoBan,
        ...chiSoCa,
        ...(moHinhGoi ? { moHinh: moHinhGoi.tenMoHinh } : {}),
        ...(moHinhGoi?.thamSoGui ? { thamSoGui: moHinhGoi.thamSoGui } : {}),
      };
      daXongJsonlIds.add(String(ca.id));
      fs.appendFileSync(tepKetQuaJsonl, `${JSON.stringify(dong)}\n`, 'utf8');
      soLieu.ketQuaJsonl.daGhiMoi += 1;
    };
    const nhom4ChoSan = choNhomDung
      ? (ca.maDung ? String(ca.maDung).slice(0, 4) : (Array.isArray(ca.nhomDung) && ca.nhomDung[0] ? String(ca.nhomDung[0]).slice(0, 4) : null))
      : null;
    const maChuong = nhom4ChoSan ? nhom4ChoSan.slice(0, 2) : (ca.maDung ? String(ca.maDung).slice(0, 2) : '00');
    const oChuong = choNhomDung
      ? (CHUONG_CO_LOP_DI_BANG.has(maChuong) ? soLieu.theoNhomChuong.coLopDiBang10 : soLieu.theoNhomChuong.conLai87)
      : null;
    if (oChuong) oChuong.soCa += 1;

    const moDauCa = moDauDayDu ? ca.ten : ca.loiMoDau;
    const truyVanNhungCa = batBoKhuonMau ? xoaKhuonMauHanhChinh(moDauCa) : moDauCa;
    const dsMaNhungCa = cauHinhKenhNhung
      ? (await goiYNhomNhungSach(truyVanNhungCa, {
          k: cauHinhKenhNhung.k,
          choPhepChuong98: userAskedForChapter98(truyVanNhungCa),
          chiMuc: idxNhung,
          embedder: embedderNhung,
        })).map((x) => x.ma)
      : null;
    const kenhBoSungCa = cauHinhKenhNhung && cauHinhKenhNhung.cach === 'cong-diem' && dsMaNhungCa && dsMaNhungCa.length
      ? [{ ten: K_NHUNG_TEN, trongSo: TRONG_SO_K_CAU_LUAT, dsMa4: dsMaNhungCa }]
      : null;
    const pheuCa = kenhBoSungCa
      ? (arg) => hopNhatUngVien4So({
          ...arg,
          ...(boKenh.length ? { boKenh } : {}),
          ...(batBoKhuonMau ? { boKhuonMau: true } : {}),
          kenhBoSung: kenhBoSungCa,
        })
      : pheuKhongTienLe;
    const timRoCa = kenhBoSungCa
      ? async (cauTim) => {
          const r = await pheuCa({ truyVan: cauTim, gioiHanNhom: 20 });
          return ((r && r.ungVien4So) || [])
            .map((u) => String(typeof u === 'string' ? u : u && u.ma4))
            .filter((m) => /^\d{4}$/.test(m));
        }
      : null;
    let soCa = moSoCa({
      maLuot: ca.id,
      kenh: 'ERP',
      nguoiTraLoi: 'KHACH_GIA_LAP',
      loiKhach: moDauCa,
      ...(tranLuotOpt != null ? { tranLuot: tranLuotOpt } : {}),
    });

    const tranVong = tranLuotRiengOpt
      ? (tranLuotRiengOpt.dau + tranLuotRiengOpt.cay + (batMienLuotHoiMo ? 1 : 0) + 3)
      : ((soCa.luotHoi.tranLuot || 4) + (batMienLuotHoiMo ? 1 : 0) + 3);
    let daDungDau = 0;
    let daDungCay = 0;
    const lichSuLuotCa = [];
    let loiRaCuoi = null;
    let kqBoDiBacCuoi = null;
    let daKetThuc = false;
    let soCauCa = 0;
    let daTuDocCa = false;
    let tuDocConLai = batDocMoDau ? 12 : 0;
    const daThuTuDoc = batDocMoDau ? new Set() : null;
    const cauHoiTruocChoThua = [];
    const caCayBieuS8 = ttCayBieuS8 ? taoCaCayBieuS8() : null;
    const cauHoiTrongCa = tkGhepChuoi ? new Map() : null;
    const cacheLapTrongCa = tkGhepChuoi ? new Map() : null;
    let rLapDau = null;
    let rLapCuoi = null;
    let daDoiChuSauCauMo = false;
    const lapTruongHopCoGhi = tkGhepChuoi
      ? async (chuTruyVan, lapOpts = {}) => {
          const khoa = `${String(chuTruyVan || '')}\n${(lapOpts.boKenh || []).join(',')}\n${batBoKhuonMau ? 1 : 0}:${batKhongBacDaGiaTri ? 1 : 0}:${String(cheDoCauTimDai)}`;
          if (!cacheLapTrongCa.has(khoa)) {
            const res = await lapCacTruongHop(chuTruyVan, {
              ...lapOpts,
              ...(batBoKhuonMau ? { boKhuonMau: true } : {}),
              ...(batKhongBacDaGiaTri ? { khongBacDaGiaTri: true } : {}),
              ...(cauHinhCauTimDai ? { cauTimDai: cheDoCauTimDai } : {}),
              ...(timRoCa ? { timRo: timRoCa } : {}),
            });
            if (cauHinhKenhNhung && dsMaNhungCa && dsMaNhungCa.length) {
              if (cauHinhKenhNhung.cach === 'xen-ke') {
                res.thuTuDoc = tronXenKeThuTuDoc(res.thuTuDoc, dsMaNhungCa, 40);
                if (Array.isArray(res.nhomDocDau)) res.nhomDocDau = res.thuTuDoc.slice(0, 5).map((m) => ({ ma4: m, ten: String(chu(`bieu:${m}`) || '').slice(0, 60) }));
              } else if (cauHinhKenhNhung.cach === 'bo-sung') {
                res.thuTuDoc = boSungSauTop5(res.thuTuDoc, dsMaNhungCa, 40);
                if (Array.isArray(res.nhomDocDau)) res.nhomDocDau = res.thuTuDoc.slice(0, 5).map((m) => ({ ma4: m, ten: String(chu(`bieu:${m}`) || '').slice(0, 60) }));
              }
            }
            cacheLapTrongCa.set(khoa, res);
            if (!rLapDau) rLapDau = res;
            rLapCuoi = res;
          } else {
            rLapCuoi = cacheLapTrongCa.get(khoa);
          }
          return cacheLapTrongCa.get(khoa);
        }
      : null;

    if (BO_DEM_TEP) BO_DEM_TEP.batDauCa();
    for (let vong = 0; vong < tranVong; vong += 1) {
      const diBacOpts = {
        kemRuiRo: false,
        dungPheu7Kenh: true,
        ...(batGopBacCay ? { gopBacCay: tranGopBacCay } : {}),
        ...(pheuCa ? { hopNhatUngVien4So: pheuCa } : {}),
      };
      const chayGhepChuoiOpts = {
        boKenh,
        diBacOpts,
        ...(batNhanDangNhom ? { nhanDangNhom: true } : {}),
        ...(batXacNhanMotNhom ? { xacNhanMotNhom: true } : {}),
        ...(batXacNhanLechChuong ? { xacNhanLechChuong: true } : {}),
        ...(batLoiThoatCayBieu ? { loiThoatCayBieu: true } : {}),
        ...(batHoiMoBuoc0 ? { hoiMoBuoc0: true } : {}),
        ...(batHoiMoNgay ? { hoiMoNgayKhiKhongNghia: true } : {}),
        ...(batHoiMoBuoc0 && batMienLuotHoiMo ? { mienLuotHoiMo: true } : {}),
        ...(batTienLeLechThanhDieuKien ? { tienLeLechThanhDieuKien: true } : {}),
        ...(batTuTraLoiThongSo ? { tuTraLoiThongSo: true } : {}),
        ...(lapTruongHopCoGhi ? { lapCacTruongHop: lapTruongHopCoGhi } : {}),
      };
      const tranLuotGocVong = soCa.luotHoi.tranLuot;
      if (tranLuotRiengOpt) {
        soCa.luotHoi.tranLuot = Math.max(tranLuotGocVong, (Number(soCa.luotHoi.daHoi) || 0) + 1);
      }
      let kqLuot = dieuPhoi === 'ghep-chuoi'
        ? await chayLuotGhepChuoiDem(soCa, chayGhepChuoiOpts)
        : await chayMotLuotHoiThoai(soCa, {
            ...(nhom4ChoSan ? { dauVaoBoSung: { nhom4DauVao: nhom4ChoSan } } : {}),
            ...(batTienLeLechThanhDieuKien ? { tienLeLechThanhDieuKien: true } : {}),
            diBacOpts,
          });
      if (tranLuotRiengOpt) {
        soCa.luotHoi.tranLuot = tranLuotGocVong;
        if (kqLuot?.soCa?.luotHoi) kqLuot.soCa.luotHoi.tranLuot = tranLuotGocVong;
        if (kqLuot?.loiRa?.loai === 'DUNG_HOI') {
          const loaiDuKien = phanLoaiLuotHoi(kqLuot.loiRa.cauHoi);
          const laCauMoMien = loaiDuKien === 'cauMo' && batMienLuotHoiMo && !soCa.luotHoi?.daMienLuotHoiMo;
          const vuotRieng = !laCauMoMien && (loaiDuKien === 'cayBieu' ? daDungCay >= tranLuotRiengOpt.cay : daDungDau >= tranLuotRiengOpt.dau);
          if (vuotRieng) {
            soCa.luotHoi.tranLuot = Number(soCa.luotHoi.daHoi) || 0;
            kqLuot = await chayLuotGhepChuoiDem(soCa, chayGhepChuoiOpts);
            soCa.luotHoi.tranLuot = tranLuotGocVong;
            if (kqLuot?.soCa?.luotHoi) kqLuot.soCa.luotHoi.tranLuot = tranLuotGocVong;
          }
        }
      }
      soCa = kqLuot.soCa;
      loiRaCuoi = kqLuot.loiRa;
      kqBoDiBacCuoi = kqLuot.ketQuaBoDiBac;
      const bacHienTai = choNhomDung ? xacDinhBacDungTuVet(soCa) : null;

      // Kiểm câu thừa ở lượt liền trước (chỉ tính với dữ kiện không phải KHONG_RO của TIEN_TRI)
      while (cauHoiTruocChoThua.length) {
        const prev = cauHoiTruocChoThua.shift();
        const truoc = [...prev.conSongTruoc].sort().join('|');
        const sau = [...soCa.ungVien.conSong].map(String).sort().join('|');
        if (truoc === sau) {
          soLieu.cauThua += 1;
          ghiMau('cauThua', { id: ca.id, khoa: prev.khoa, conSong: soCa.ungVien.conSong.slice(0, 6), ...(choNhomDung ? { maDung: ca.maDung } : {}) }, bacHienTai);
        }
      }

      // Kiểm chứng độc lập: không có dữ kiện bằng chứng hỏng nào được coi là hợp lệ hoặc dùng để loại ứng viên
      const khoaKhongHopLe = new Set();
      for (const d of soCa.duKien) {
        if (d.giaTri === 'KHONG_RO') continue;
        const kqBc = kiemBangChung(soCa, d);
        if (!kqBc.hopLe) {
          khoaKhongHopLe.add(d.khoa);
          if (d.hopLe === true) {
            soLieu.duKienKhongBangChung += 1;
            ghiMau('duKienKhongBangChung', { id: ca.id, khoa: d.khoa, giaTri: d.giaTri, lyDo: kqBc.lyDoKhongHopLe, ...(choNhomDung ? { maDung: ca.maDung } : {}) }, bacHienTai);
          }
        }
      }
      for (const b of soCa.ungVien.biLoai || []) {
        if ((b.duKien || []).some((k) => khoaKhongHopLe.has(k))) {
          soLieu.duKienKhongBangChung += 1;
          ghiMau('duKienKhongBangChung', { id: ca.id, maLoai: b.ma, duKien: b.duKien, ...(choNhomDung ? { maDung: ca.maDung } : {}) }, bacHienTai);
        }
      }

      if (loiRaCuoi.loai !== 'DUNG_HOI') {
        daKetThuc = true;
        break;
      }

      const cauHoi = loiRaCuoi.cauHoi || [];
      if (ttCayBieuS8 && caCayBieuS8) {
        await theoDoiLuotCayBieuS8(ttCayBieuS8, {
          ca,
          soCa,
          kqBoDiBacCuoi,
          cauHoi,
          nhom4ChoSan,
          bangLa8,
          traLoiFn,
          nguoi,
          caTheoDoi: caCayBieuS8,
        });
      }
      if (batDocMoDau && tuDocConLai > 0) {
        const docDuoc = [];
        for (const c of cauHoi) {
          if (!c || !c.khoa || daThuTuDoc.has(c.khoa)) continue;
          daThuTuDoc.add(c.khoa);
          const kqDoc = docDuKienTuSoCa(c, soCa);
          if (kqDoc) docDuoc.push({ c, kqDoc });
        }
        if (docDuoc.length) {
          if (!daTuDocCa) { daTuDocCa = true; tkDocMoDau.soCaCoDoc += 1; }
          const duKienTuMoDau = [];
          for (const { c, kqDoc } of docDuoc) {
            tkDocMoDau.soDuKienDocDuoc += 1;
            const tt = traLoiTienTri([c], { maDung: ca.maDung });
            const dkTt = tt.duKien?.[0];
            if (dkTt && dkTt.giaTri !== 'KHONG_RO') {
              if (dkTt.giaTri !== kqDoc.giaTri) {
                tkDocMoDau.docSaiSoVoiTienTri += 1;
                if (tkDocMoDau.mauDocSai.length < 30) {
                  tkDocMoDau.mauDocSai.push({
                    id: ca.id,
                    maDung: ca.maDung,
                    khoa: c.khoa,
                    docGiaTri: kqDoc.giaTri,
                    tienTriGiaTri: dkTt.giaTri,
                    trich: kqDoc.trich,
                    moDau: moDauCa.slice(0, 240),
                  });
                }
              } else {
                tkDocMoDau.soCaDocKhopTienTri += 1;
                if (tkDocMoDau.mauDocDung.length < 20) {
                  tkDocMoDau.mauDocDung.push({ id: ca.id, khoa: c.khoa, giaTri: kqDoc.giaTri, trich: kqDoc.trich });
                }
              }
            } else {
              const trongPhamVi = Boolean(ca.maDung && khopMaTrongGiu(ca.maDung, c.ungVienPhanBiet));
              const giuMa = trongPhamVi && khopMaTrongGiu(ca.maDung, (c.luaChon || []).find((o) => String(o.value) === String(kqDoc.giaTri))?.giu || []);
              if (trongPhamVi && !giuMa) {
                tkDocMoDau.docLoaiMaDungKhiBay += 1;
                if (tkDocMoDau.mauDocLoaiMaDung.length < 20) {
                  tkDocMoDau.mauDocLoaiMaDung.push({ id: ca.id, maDung: ca.maDung, khoa: c.khoa, docGiaTri: kqDoc.giaTri, trich: kqDoc.trich, moDau: moDauCa.slice(0, 240) });
                }
              } else {
                tkDocMoDau.docNgoaiPhamViMaDung += 1;
              }
            }
            duKienTuMoDau.push({ khoa: c.khoa, giaTri: kqDoc.giaTri, bangChung: { loai: 'LOI_KHACH', trich: kqDoc.trich } });
          }
          const daHoiTruoc = soCa.luotHoi.daHoi;
          soCa = nhanTraLoi(soCa, { duKien: duKienTuMoDau });
          soCa.luotHoi.daHoi = daHoiTruoc;
          tuDocConLai -= 1;
          vong -= 1;
          continue;
        }
      }
      for (const c of cauHoi) {
        if (cauHoiTrongCa && c && c.khoa && !cauHoiTrongCa.has(c.khoa)) {
          cauHoiTrongCa.set(c.khoa, c);
        }
        soCauCa += 1;
        soLieu.tongCauHoi += 1;
        if (batNhanDangNhom && c.nguon === 'NHAN_DANG_NHOM') soLieu.nhanDangNhom.soCauHoi += 1;
        if (batXacNhanLechChuong && c.lyDoHoi === 'XAC_NHAN_LECH_CHUONG') soLieu.nhanDangNhom.hoiXacNhanLech += 1;
        if (c.loaiCau !== 'DU_KIEN') {
          soLieu.cauThamChieu += 1;
          ghiMau('cauThamChieu', { id: ca.id, khoa: c.khoa, noiDung: c.noiDung, ...(choNhomDung ? { maDung: ca.maDung } : {}) }, bacHienTai);
        }
        const daCoKhoa = soCa.duKien.some((d) => d.khoa === c.khoa && d.hopLe === true && d.giaTri !== 'KHONG_RO');
        if (daCoKhoa && c.xacNhanMauThuan !== true) {
          soLieu.cauHoiLai += 1;
          ghiMau('cauHoiLai', { id: ca.id, khoa: c.khoa, ten: ca.loiMoDau, ...(choNhomDung ? { maDung: ca.maDung } : {}) }, bacHienTai);
        }
        if (tkGopBacCay) {
          const luaChonCau = Array.isArray(c.luaChon) ? c.luaChon : [];
          if (luaChonCau.length > 0) tkGopBacCay.luaChonMoiCau.push(luaChonCau.length);
          for (const opt of luaChonCau) {
            const len = String(opt?.labelVi ?? opt?.value ?? '').length;
            tkGopBacCay.doDaiNhanMoiCau.push(len);
            if (len > 160) tkGopBacCay.vuot160MoiCau += 1;
            if (len > 320) tkGopBacCay.vuot320MoiCau += 1;
          }
          if (String(c.khoa || '').startsWith('chon_duoi_bieu_')) {
            tkGopBacCay.soCauCayBieu += 1;
            if (luaChonCau.length > 0) tkGopBacCay.luaChonCauCayBieu.push(luaChonCau.length);
            const nutHoi = nutTuKhoaChonDuoi(c.khoa);
            if (nutHoi && luaChonCau.some((opt) => thongTinNutBieu(opt?.value)?.cha && thongTinNutBieu(opt?.value)?.cha !== nutHoi)) {
              tkGopBacCay.soCauDaGopBac += 1;
            }
            for (const opt of luaChonCau) {
              const len = String(opt?.labelVi ?? opt?.value ?? '').length;
              tkGopBacCay.doDaiNhanCayBieu.push(len);
              if (len > 160) tkGopBacCay.vuot160CayBieu += 1;
              if (len > 320) tkGopBacCay.vuot320CayBieu += 1;
            }
          }
        }
      }

      const coCauMo = batHoiMoBuoc0 && cauHoi.some((c) => c && (c.nguon === 'BUOC_0_CAU_MO' || c.cauMo === true));
      let chuTruocMo = null;
      let thuTuTruocMo = null;
      if (coCauMo) {
        soLieu.hoiMoBuoc0.soCauMoDaHoi += 1;
        chuTruocMo = chuCuaKhach(soCa);
        thuTuTruocMo = rutThuTuDoc4So(await lapTruongHopCoGhi(chuTruocMo, { boKenh }));
      }

      const phanHoi = await traLoiFn(cauHoi, ca);
      for (const kb of phanHoi.cauBay || []) {
        soLieu.cauBay += 1;
        ghiMau('cauBay', { id: ca.id, khoa: kb, maDung: ca.maDung, ten: ca.loiMoDau }, bacHienTai);
      }

      congTraLoiLechMoHinh(soLieu, nguoi, cauHoi, phanHoi, ca);

      let duKienGui = phanHoi.duKien || [];
      const daHoiTruocLuot = Number(soCa?.luotHoi?.daHoi) || 0;
      const daMienMoTruocLuot = Boolean(soCa?.luotHoi?.daMienLuotHoiMo);
      const soMienXacNhanTruoc = Number(soCa?.luotHoi?.soMienXacNhan) || 0;
      const loaiLuotHoiCa = phanLoaiLuotHoi(cauHoi);
      if (tatKiemBangChung && cauHoi.length > 0) {
        const c0 = cauHoi[0];
        const gtGia = c0.luaChon?.[0]?.value ? String(c0.luaChon[0].value) : 'GIA_TRICH_SAI';
        duKienGui = [{ khoa: c0.khoa, giaTri: gtGia, bangChung: { loai: 'LOI_KHACH', trich: 'chung_tu_khong_co_trong_loi_khach' } }];
        const banKhongKiem = JSON.parse(JSON.stringify(soCa));
        banKhongKiem.vanBanKhach.push({ luot: banKhongKiem.vanBanKhach.length + 1, vai: 'KHACH', chu: 'Không rõ', traLoiCho: [c0.khoa] });
        banKhongKiem.duKien.push({ khoa: c0.khoa, giaTri: gtGia, bangChung: duKienGui[0].bangChung, hopLe: true });
        banKhongKiem.luotHoi.daHoi += 1;
        banKhongKiem.luotHoi.cauDaHoi.push(c0.khoa);
        soCa = banKhongKiem;
      } else {
        const soCaSau = nhanTraLoi(soCa, {
          loiKhach: phanHoi.loiKhach,
          taiLieu: phanHoi.taiLieu,
          duKien: duKienGui,
        });
        for (const d of soCaSau.duKien.slice(soCa.duKien.length)) {
          if (d.biDoiKhongRo) soLieu.bangChungBiBac += 1;
          if (d.giaTri === 'KHONG_RO') soLieu.cauKhongRo += 1;
          if (batLoiThoatCayBieu && d.hopLe === true && d.giaTri === 'KHONG_MUC_NAO_DUNG' && soLieu.nhanDangNhom) {
            soLieu.nhanDangNhom.khachThoatCayBieu += 1;
          }
          if (nguoi === NGUOI_GIA_LAP.TIEN_TRI && d.hopLe === true && d.giaTri !== 'KHONG_RO') {
            cauHoiTruocChoThua.push({ khoa: d.khoa, conSongTruoc: soCa.ungVien.conSong });
          }
        }
        soCa = soCaSau;
      }
      const daHoiSauLuot = Number(soCa?.luotHoi?.daHoi) || 0;
      const vuaMienCauMo = Boolean(soCa?.luotHoi?.daMienLuotHoiMo) && !daMienMoTruocLuot;
      // G14 (#3057): câu xác nhận lệch chương được miễn tính lượt vẫn là một lượt khách thật sự trả lời, ghi vào lịch sử lượt.
      const vuaMienXacNhan = (Number(soCa?.luotHoi?.soMienXacNhan) || 0) > soMienXacNhanTruoc;
      if (daHoiSauLuot > daHoiTruocLuot || vuaMienCauMo || vuaMienXacNhan) {
        if (!vuaMienCauMo && !vuaMienXacNhan) {
          if (loaiLuotHoiCa === 'cayBieu') daDungCay += 1;
          else daDungDau += 1;
        }
        lichSuLuotCa.push({
          luot: lichSuLuotCa.length + 1,
          loai: loaiLuotHoiCa,
          dsKhoa: cauHoi.map((c) => c?.khoa).filter(Boolean),
          dsNguon: cauHoi.map((c) => c?.nguon || null),
        });
      }
      if (coCauMo) {
        const chuSauMo = chuCuaKhach(soCa);
        if (chuSauMo !== chuTruocMo) {
          daDoiChuSauCauMo = true;
          soLieu.hoiMoBuoc0.soCaTraLoiMoCoNghia += 1;
          const rSauMo = await lapTruongHopCoGhi(chuSauMo, { boKenh });
          const thuTuSauMo = rutThuTuDoc4So(rSauMo);
          if (thuTuSauMo.join() !== thuTuTruocMo.join()) soLieu.hoiMoBuoc0.soCaDoiThuTuDocSauCauMo += 1;
          const idxTruoc = timViTriNhomDung(thuTuTruocMo, ca);
          const daGat = new Set();
          for (const d of soCa.duKien || []) {
            if (d && d.hopLe === true && String(d.khoa).startsWith('nhanDangNhom:') && d.giaTri === 'KHONG_MO_TA_NAO') {
              for (const ma of String(d.khoa).slice('nhanDangNhom:'.length).split('|')) daGat.add(ma);
            }
          }
          const top5Sau = thuTuSauMo.filter((m) => !daGat.has(m)).slice(0, 5);
          const idxSau = timViTriNhomDung(top5Sau, ca);
          if ((idxTruoc < 0 || idxTruoc >= 5) && idxSau >= 0 && idxSau < 5) soLieu.hoiMoBuoc0.soCaNhomDungVao5DauNhoCauMo += 1;
        }
      }
    }

    const bacDungCuoi = choNhomDung ? xacDinhBacDungTuVet(soCa) : null;
    dsLuotThucHoi.push(lichSuLuotCa.length);
    if (ttCayBieuS8 && caCayBieuS8) {
      chotCaCayBieuS8(ttCayBieuS8, caCayBieuS8);
    }

    if (!daKetThuc || !loiRaCuoi) {
      if (soCauCa === 0) soLieu.phanBoCauHoi['0'] += 1;
      else if (soCauCa === 1) soLieu.phanBoCauHoi['1'] += 1;
      else if (soCauCa === 2) soLieu.phanBoCauHoi['2'] += 1;
      else if (soCauCa === 3) soLieu.phanBoCauHoi['3'] += 1;
      else soLieu.phanBoCauHoi['4+'] += 1;

      soLieu.treo += 1;
      if (oChuong) {
        oChuong.treo += 1;
        oChuong[`dungBac${bacDungCuoi}`] += 1;
      }
      if (choNhomDung) {
        const oBac = soLieu.dungTheoBac[String(bacDungCuoi)];
        oBac.tong += 1;
        oBac.khac += 1;
        ghiMauDung('khac', { id: ca.id, maDung: ca.maDung, bacDung: bacDungCuoi, nutCuoi: soCa.vet.at(-1)?.chon || null, lyDo: 'TREO', ten: ca.loiMoDau });
      }
      ghiMau('treo', { id: ca.id, maDung: ca.maDung, ten: ca.loiMoDau }, bacDungCuoi);
      if (tkGhepChuoi) {
        if (!rLapDau) rLapDau = await lapTruongHopCoGhi(moDauCa, { boKenh });
        capNhatViTriVaTop5GhepChuoi(tkGhepChuoi, { rLap: rLapDau, soCa, loiRaCuoi, ca, ketCuc: 'chuyenGia' });
      }
      ghiDongKetQuaJsonl({
        id: ca.id,
        maDung: ca.maDung || null,
        nhom4Dung: ca.maDung ? String(ca.maDung).slice(0, 4) : null,
        pn6Dung: ca.maDung ? String(ca.maDung).slice(0, 6) : null,
        trangThai: 'treo',
        giuNhomDung: false,
        dung8So: false,
      });
      continue;
    }

    const nguyenNhanDung = choNhomDung && loiRaCuoi.loai !== 'CHOT'
      ? phanLoaiNguyenNhanDung(soCa, daKetThuc, loiRaCuoi, kqBoDiBacCuoi)
      : null;

    let ketCucCa = null;
    let trangThaiCa = 'khac';
    let dung8SoCa = false;
    let laCoDieuKienLotCa = false;
    let daChayCauS8 = false;
    if (batCauS8 && loiRaCuoi.loai !== 'CHOT' && nguyenNhanDung === 'hetCauDeHoi' && (bacDungCuoi === 4 || bacDungCuoi === 6)) {
      daChayCauS8 = true;
      const bacDungTruocS8 = bacDungCuoi;
      const nutDung = String(kqBoDiBacCuoi?.nutHienTai || soCa.vet.at(-1)?.chon || nhom4ChoSan || '');
      const moTa = rutMoTaKhach(soCa);
      let conSongLa8 = moRongLa8TuConSong(soCa.ungVien.conSong, nhom4ChoSan, bangLa8);
      const conSongLa8Dau = conSongLa8;
      const conMaDungTruocS8 = Boolean(ca.maDung && conSongLa8.includes(ca.maDung));

      const daHoiS8 = new Set();
      const dauDocGop = new Set();
      const dauDocDaHoi = new Set();
      const dauDocDonLe = new Set();

      for (const tenDauDoc of DAU_DOC_S8_DON_LE) {
        const hDon = hopNhatCauHoi({ ungVien: conSongLa8Dau, moTa, nguon: [tenDauDoc] });
        if ((hDon.cauCoTheHoi || []).some((c) => cauTachDuoc(c, conSongLa8Dau))) {
          dauDocDonLe.add(tenDauDoc);
        }
      }

      let hHienTai = hopNhatCauHoi({ ungVien: conSongLa8, moTa });
      let canTinhLaiH = false;
      let soCauS8Ca = 0;
      let cauBayTrongPhamViCa = 0;
      let cauBayNgoaiPhamViCa = 0;
      let daBiS8Loai = false;
      let thongTinBiS8Loai = null;

      for (let vongS8 = 0; vongS8 < TRAN_VONG_S8 && conSongLa8.length > 1; vongS8 += 1) {
        if (canTinhLaiH) {
          hHienTai = hopNhatCauHoi({ ungVien: conSongLa8, moTa });
          canTinhLaiH = false;
        }
        const dsCau = (hHienTai.cauCoTheHoi || []).filter((c) => !daHoiS8.has(c.khoa) && cauTachDuoc(c, conSongLa8));
        for (const c of dsCau) {
          if (c.nguon) dauDocGop.add(c.nguon);
        }
        if (!dsCau.length) break;

        const c = dsCau[0];
        daHoiS8.add(c.khoa);
        soCauS8Ca += 1;
        soCauCa += 1;
        soLieu.tongCauHoi += 1;
        if (c.nguon) dauDocDaHoi.add(c.nguon);

        if (c.loaiCau !== 'DU_KIEN') {
          soLieu.cauThamChieu += 1;
          ghiMau('cauThamChieu', { id: ca.id, khoa: c.khoa, noiDung: c.noiDung, maDung: ca.maDung, nguon: c.nguon, quaCauS8: true }, bacDungTruocS8);
        }

        const phanHoi = await traLoiFn([c], ca);
        congTraLoiLechMoHinh(soLieu, nguoi, [c], phanHoi, ca);
        if (Array.isArray(phanHoi.cauBay) && phanHoi.cauBay.length) {
          const trongPhamVi = Boolean(ca.maDung && khopMaTrongGiu(ca.maDung, c.ungVienPhanBiet));
          for (const kb of phanHoi.cauBay) {
            soLieu.cauBay += 1;
            if (trongPhamVi) cauBayTrongPhamViCa += 1;
            else cauBayNgoaiPhamViCa += 1;
            ghiMau('cauBay', { id: ca.id, khoa: kb, maDung: ca.maDung, ten: ca.loiMoDau, nguon: c.nguon, trongPhamVi, quaCauS8: true }, bacDungTruocS8);
          }
        }

        const truocDuKienLen = soCa.duKien.length;
        const soCaSau = nhanTraLoi(soCa, {
          loiKhach: phanHoi.loiKhach,
          taiLieu: phanHoi.taiLieu,
          duKien: phanHoi.duKien || [],
        });
        const duKienMoi = soCaSau.duKien.slice(truocDuKienLen);
        for (const d of duKienMoi) {
          if (d.biDoiKhongRo) soLieu.bangChungBiBac += 1;
          if (d.giaTri === 'KHONG_RO') soLieu.cauKhongRo += 1;
          if (d.giaTri !== 'KHONG_RO') {
            const kqBc = kiemBangChung(soCaSau, d);
            if (!kqBc.hopLe && d.hopLe === true) {
              soLieu.duKienKhongBangChung += 1;
              ghiMau('duKienKhongBangChung', { id: ca.id, khoa: d.khoa, giaTri: d.giaTri, lyDo: kqBc.lyDoKhongHopLe, maDung: ca.maDung, quaCauS8: true }, bacDungTruocS8);
            }
          }
        }
        soCa = soCaSau;

        const dMoi = duKienMoi.find((d) => d && d.khoa === c.khoa) || null;
        if (dMoi && dMoi.hopLe === true && dMoi.giaTri !== 'KHONG_RO') {
          const kqAp = apDungTraLoi(conSongLa8, c, dMoi.giaTri);
          const coMaDungTruocBuoc = Boolean(ca.maDung && conSongLa8.includes(ca.maDung));
          const coMaDungSauBuoc = Boolean(ca.maDung && kqAp.conSong.includes(ca.maDung));
          if (coMaDungTruocBuoc && !coMaDungSauBuoc && !daBiS8Loai) {
            daBiS8Loai = true;
            const optChon = (c.luaChon || []).find((o) => String(o.value) === String(dMoi.giaTri));
            thongTinBiS8Loai = {
              id: ca.id,
              maDung: ca.maDung,
              bacDung: bacDungTruocS8,
              khoa: c.khoa,
              nguon: c.nguon,
              noiDung: c.noiDung,
              luaChon: dMoi.giaTri,
              nhanLuaChon: optChon ? String(optChon.labelVi || optChon.value) : String(dMoi.giaTri),
              canCuCau: c.canCuCau || [],
            };
          }
          if (kqAp.conSong.length !== conSongLa8.length) {
            conSongLa8 = kqAp.conSong;
            canTinhLaiH = true;
          }
        }
      }

      const pn6SongTruocS8 = [...new Set(conSongLa8Dau.map((m) => m.slice(0, 6)))];
      const toiDung6SoTruocS8 = Boolean(ca.maDung && pn6SongTruocS8.length === 1 && pn6SongTruocS8[0] === ca.maDung.slice(0, 6));
      const pn6Song = [...new Set(conSongLa8.map((m) => m.slice(0, 6)))];
      const coCauS8 = soCauS8Ca > 0;
      const conMaDungSauS8 = Boolean(ca.maDung && conSongLa8.includes(ca.maDung));
      const toiDung8So = Boolean(ca.maDung && conSongLa8.length === 1 && conSongLa8[0] === ca.maDung);
      const toiSai8So = Boolean(conSongLa8.length === 1 && (!ca.maDung || conSongLa8[0] !== ca.maDung));
      const toiDung6So = Boolean(ca.maDung && pn6Song.length === 1 && pn6Song[0] === ca.maDung.slice(0, 6));
      const goMoiLen6So = Boolean(!toiDung6SoTruocS8 && toiDung6So);
      const chiDung6So = Boolean(toiDung6So && conSongLa8.length >= 2);

      const infoS8 = {
        coCauS8,
        dauDocGop,
        dauDocDaHoi,
        dauDocDonLe,
        toiDung6So,
        toiDung6SoTruocS8,
        goMoiLen6So,
        chiDung6So,
        toiDung8So,
        toiSai8So,
        conMaDungTruocS8,
        conMaDungSauS8,
        cauBayTrongPhamViCa,
        cauBayNgoaiPhamViCa,
        soCauS8Ca,
      };
      const oS8Bac = bacDungTruocS8 === 4 ? soLieu.thongKeCauS8.bac4 : soLieu.thongKeCauS8.bac6;
      capNhatOThongKeCauS8(oS8Bac, infoS8);
      capNhatOThongKeCauS8(soLieu.thongKeCauS8.tong, infoS8);

      if (thongTinBiS8Loai && soLieu.thongKeCauS8.mauMaDungBiLoai.length < 20) {
        soLieu.thongKeCauS8.mauMaDungBiLoai.push(thongTinBiS8Loai);
      }
      if (!conMaDungSauS8) {
        soLieu.thongKeCauS8.mauMatMaDungImLang.push({
          id: ca.id,
          maDung: ca.maDung,
          bacDung: bacDungTruocS8,
          nutDung,
          lyDo: !conMaDungTruocS8 ? 'MAT_TRUOC_S8' : 'BI_S8_LOAI',
          conSongMau: conSongLa8.slice(0, 6),
        });
      }
      if (!coCauS8) {
        if (bacDungTruocS8 === 4) {
          const k4 = nhom4ChoSan || 'KHONG_RO';
          demNhom4KhongCoCauS8.set(k4, (demNhom4KhongCoCauS8.get(k4) || 0) + 1);
        } else {
          const nutSo = boTd(chuanMaBieu(nutDung) || '');
          const k6 = pn6Song.length === 1
            ? pn6Song[0]
            : (ca.maDung ? String(ca.maDung).slice(0, 6) : (nutSo.length >= 6 ? nutSo.slice(0, 6) : (nhom4ChoSan || 'KHONG_RO')));
          demPn6KhongCoCauS8.set(k6, (demPn6KhongCoCauS8.get(k6) || 0) + 1);
        }
      }

      if (conSongLa8.length === 1) {
        if (toiDung8So) {
          soLieu.chotDung += 1;
          if (oChuong) oChuong.chotDung += 1;
          trangThaiCa = 'chotDung';
          ketCucCa = 'giuDuoc';
          dung8SoCa = true;
        } else {
          soLieu.chotSai += 1;
          if (oChuong) oChuong.chotSai += 1;
          ghiMau('chotSai', { id: ca.id, maDung: ca.maDung, maChot: conSongLa8[0], ten: ca.ten, quaCauS8: true }, bacDungTruocS8);
          trangThaiCa = 'chotSai';
          ketCucCa = 'roi';
        }
      } else if (conMaDungSauS8) {
        soLieu.coDieuKienChua += 1;
        if (oChuong) oChuong.coDieuKienChua += 1;
        trangThaiCa = 'coDieuKienChua';
        ketCucCa = 'giuDuoc';
      } else {
        soLieu.coDieuKienLot += 1;
        if (oChuong) oChuong.coDieuKienLot += 1;
        ghiMau('coDieuKienLot', { id: ca.id, maDung: ca.maDung, maDau: conSongLa8.slice(0, 5), ten: ca.loiMoDau, quaCauS8: true }, bacDungTruocS8);
        trangThaiCa = 'coDieuKienLot';
        ketCucCa = 'roi';
        laCoDieuKienLotCa = true;
      }
    }

    if (soCauCa === 0) soLieu.phanBoCauHoi['0'] += 1;
    else if (soCauCa === 1) soLieu.phanBoCauHoi['1'] += 1;
    else if (soCauCa === 2) soLieu.phanBoCauHoi['2'] += 1;
    else if (soCauCa === 3) soLieu.phanBoCauHoi['3'] += 1;
    else soLieu.phanBoCauHoi['4+'] += 1;

    if (batNhanDangNhom) {
      for (const d of soCa.duKien || []) {
        if (!d || d.hopLe !== true || !String(d.khoa).startsWith('nhanDangNhom:')) continue;
        if (String(d.giaTri).startsWith('NHOM_')) soLieu.nhanDangNhom.khachChonNhom += 1;
        else if (d.giaTri === 'KHONG_MO_TA_NAO') soLieu.nhanDangNhom.khachNoiKhong += 1;
      }
    }
    if (!daChayCauS8) {
      if (loiRaCuoi.loai === 'CHOT') {
        const dung = ca.maDung ? loiRaCuoi.maChot === ca.maDung : (ca.nhomDung || []).includes(String(loiRaCuoi.maChot).slice(0, 4));
        if (dung) {
          soLieu.chotDung += 1;
          if (oChuong) oChuong.chotDung += 1;
          ketCucCa = 'giuDuoc';
          trangThaiCa = 'chotDung';
          dung8SoCa = true;
        } else {
          soLieu.chotSai += 1;
          if (oChuong) oChuong.chotSai += 1;
          ghiMau('chotSai', { id: ca.id, maDung: ca.maDung, maChot: loiRaCuoi.maChot, ten: ca.ten }, bacDungCuoi);
          ketCucCa = 'roi';
          trangThaiCa = 'chotSai';
        }
      } else if (loiRaCuoi.loai === 'CO_DIEU_KIEN') {
        // G11 (khế ước S9): lối ra một mã 8 số kèm điều kiện "hàng đúng mô tả của nhóm khách đã chọn". Đếm riêng đúng / sai;
        // ca vẫn được đếm vào coDieuKienChua hoặc coDieuKienLot như mọi lối ra có điều kiện khác.
        if (batNhanDangNhom && loiRaCuoi.lyDo === 'NHOM_DO_KHACH_NHAN_DANG') {
          const maDieuKien = String((loiRaCuoi.dapAnDieuKien || [])[0]?.ma || '');
          const dungMa = ca.maDung ? maDieuKien === ca.maDung : (ca.nhomDung || []).includes(maDieuKien.slice(0, 4));
          if (dungMa) {
            soLieu.nhanDangNhom.motMaDung += 1;
            dung8SoCa = true;
          } else {
            soLieu.nhanDangNhom.motMaSai += 1;
            ghiMau('motMaSai', { id: ca.id, maDung: ca.maDung, maDieuKien, ten: ca.loiMoDau }, bacDungCuoi);
          }
        }
        if (batTienLeLechThanhDieuKien && loiRaCuoi.lyDo === 'TIEN_LE_LECH_MA' && soLieu.tienLeLechMa) {
          const nhanh = Array.isArray(loiRaCuoi.dapAnDieuKien) ? loiRaCuoi.dapAnDieuKien : [];
          const nhanhLuat = nhanh.filter((n) => n && n.nguonPhuongAn === 'LUAT_BIEU_THUE');
          const nhanhTl = nhanh.filter((n) => n && n.nguonPhuongAn === 'TIEN_LE_HAI_QUAN');
          const coDungTrongBang = demNhomDungTrongBang(nhanh, ca);
          const dungLuat = nhanhLuat.length > 0 && demNhomDungTrongBang(nhanhLuat, ca);
          const dungTl = nhanhTl.length > 0 && demNhomDungTrongBang(nhanhTl, ca);
          soLieu.tienLeLechMa.tong += 1;
          if (coDungTrongBang) soLieu.tienLeLechMa.coMaDung += 1;
          else soLieu.tienLeLechMa.khongCoMaDung += 1;
          if (dungLuat) soLieu.tienLeLechMa.dungTheoMaLuat += 1;
          else if (dungTl) soLieu.tienLeLechMa.dungNhoMaTienLe += 1;
        }
        if (demNhomDungTrongBang(loiRaCuoi.dapAnDieuKien, ca)) {
          soLieu.coDieuKienChua += 1;
          if (oChuong) oChuong.coDieuKienChua += 1;
          ketCucCa = 'giuDuoc';
          trangThaiCa = 'coDieuKienChua';
        } else {
          soLieu.coDieuKienLot += 1;
          if (oChuong) oChuong.coDieuKienLot += 1;
          ghiMau('coDieuKienLot', { id: ca.id, maDung: ca.maDung, maDau: (loiRaCuoi.dapAnDieuKien || []).slice(0, 5).map((n) => n.ma), ten: ca.loiMoDau }, bacDungCuoi);
          ketCucCa = 'roi';
          trangThaiCa = 'coDieuKienLot';
          laCoDieuKienLotCa = true;
        }
      } else if (loiRaCuoi.loai === 'CHUYEN_GIA') {
        soLieu.chuyenGia += 1;
        const ld = loiRaCuoi.lyDo || 'KHAC';
        soLieu.chuyenGiaTheoLyDo[ld] = (soLieu.chuyenGiaTheoLyDo[ld] || 0) + 1;
        if (batLoiThoatCayBieu && ld === 'BAC_NHOM_NHAN_DANG' && soLieu.nhanDangNhom) {
          soLieu.nhanDangNhom.bacNhomNhanDang += 1;
        }
        if (oChuong) {
          oChuong.chuyenGia += 1;
          oChuong.chuyenGiaTheoLyDo[ld] = (oChuong.chuyenGiaTheoLyDo[ld] || 0) + 1;
        }
        ghiMau('chuyenGia', { id: ca.id, lyDo: ld, maDung: ca.maDung, ten: ca.loiMoDau }, bacDungCuoi);
        ketCucCa = 'chuyenGia';
        trangThaiCa = 'chuyenGia';
      } else if (loiRaCuoi.loai === 'THU_LAI') {
        soLieu.thuLai += 1;
        if (oChuong) oChuong.thuLai += 1;
        ketCucCa = 'chuyenGia';
        trangThaiCa = 'thuLai';
      }
    } else if (ketCucCa == null && loiRaCuoi) {
      ketCucCa = 'roi';
    }

    if (batTuTraLoiThongSo && soLieu.tuTraLoiThongSo) {
      const td = soCa?.ghepChuoi?.tuDongThongSo;
      if (td && td.soLuotTietKiem > 0) {
        soLieu.tuTraLoiThongSo.soCaApDung += 1;
        soLieu.tuTraLoiThongSo.soLuotTietKiem += td.soLuotTietKiem;
        for (const c of td.cau || []) {
          const k = c.truc || 'khac';
          soLieu.tuTraLoiThongSo.theoTruc[k] = (soLieu.tuTraLoiThongSo.theoTruc[k] || 0) + 1;
        }
        if (soLieu.tuTraLoiThongSo.mau.length < 20) {
          soLieu.tuTraLoiThongSo.mau.push({ id: ca.id, maDung: ca.maDung, ketCuc: ketCucCa, cau: td.cau });
        }
      }
    }
    if (batHoiMoBuoc0) {
      const luotCuoi = Number(soCa?.luotHoi?.daHoi) || 0;
      const khoaLuot = luotCuoi >= 5 ? '5+' : String(luotCuoi);
      soLieu.hoiMoBuoc0.phanBoLuotHoi[khoaLuot] += 1;
    }
    if (tkGopBacCay) {
      const luotCuoi = Number(soCa?.luotHoi?.daHoi) || 0;
      const khoaLuot = luotCuoi >= 5 ? '5+' : String(luotCuoi);
      tkGopBacCay.phanBoLuotHoi[khoaLuot] += 1;
      const nhomDungIds = ca.maDung
        ? [`bieu:${String(ca.maDung).slice(0, 4)}`]
        : (Array.isArray(ca.nhomDung) ? ca.nhomDung.map((m) => `bieu:${String(m).slice(0, 4)}`) : []);
      const daToiNhom4Dung = Boolean(
        choNhomDung
        || (soCa.vet || []).some((v) => v && v.bac === 4 && nhomDungIds.includes(v.chon)),
      );
      if (daToiNhom4Dung && loiRaCuoi && loiRaCuoi.loai !== 'CHOT' && loiRaCuoi.lyDo !== 'NHOM_DO_KHACH_NHAN_DANG') {
        const dnc = tkGopBacCay.dungNhom4ChuaToiMotMa8;
        dnc.tong += 1;
        if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'HET_LUOT_HOI') dnc.hetLuotHoi += 1;
        else if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'TIEN_LE_LECH_MA') dnc.tienLeLechMa += 1;
        else if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'KHONG_CON_CAU_HOI') dnc.khongConCauHoi += 1;
        else if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'NGUOI_TRA_LOI_KHONG_RO') dnc.nguoiTraLoiKhongRo += 1;
        else if (loiRaCuoi.loai === 'CHUYEN_GIA' && loiRaCuoi.lyDo === 'CHUA_DU_CAN_CU') dnc.chuaDuCanCu += 1;
        else if (loiRaCuoi.loai === 'CHUYEN_GIA' && loiRaCuoi.lyDo === 'KHONG_UNG_VIEN') dnc.hetUngVien += 1;
        else dnc.khac += 1;
      }
    }

    let banGhiJsonlCa = null;
    if (tkGhepChuoi) {
      const moDauThongKe = batHoiMoBuoc0 && daDoiChuSauCauMo ? chuCuaKhach(soCa) : moDauCa;
      const rLapThongKe = batHoiMoBuoc0 && daDoiChuSauCauMo ? (rLapCuoi || await lapTruongHopCoGhi(moDauThongKe, { boKenh })) : (rLapDau || await lapTruongHopCoGhi(moDauCa, { boKenh }));
      if (!rLapDau) rLapDau = rLapThongKe;
      capNhatViTriVaTop5GhepChuoi(tkGhepChuoi, { rLap: rLapThongKe, soCa, loiRaCuoi, ca, ketCuc: ketCucCa || 'chuyenGia' });
      const thuTuThongKe = rutThuTuDoc4So(rLapThongKe);
      const viTriIdx = timViTriNhomDung(thuTuThongKe, ca);
      if (ghiKetQuaCa || tepKetQuaJsonl) {
        const nhomDungIdsCa = ca.maDung
          ? [`bieu:${String(ca.maDung).slice(0, 4)}`]
          : (Array.isArray(ca.nhomDung) ? ca.nhomDung.map((m) => `bieu:${String(m).slice(0, 4)}`) : []);
        const daToiNhom4DungCa = Boolean(
          choNhomDung
          || (soCa.vet || []).some((v) => v && v.bac === 4 && nhomDungIdsCa.includes(v.chon)),
        );
        let lyDoDungNhom4Ca = null;
        if (daToiNhom4DungCa && loiRaCuoi && loiRaCuoi.loai !== 'CHOT' && loiRaCuoi.lyDo !== 'NHOM_DO_KHACH_NHAN_DANG') {
          if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'HET_LUOT_HOI') lyDoDungNhom4Ca = 'hetLuotHoi';
          else if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'TIEN_LE_LECH_MA') lyDoDungNhom4Ca = 'tienLeLechMa';
          else if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'KHONG_CON_CAU_HOI') lyDoDungNhom4Ca = 'khongConCauHoi';
          else if (loiRaCuoi.loai === 'CO_DIEU_KIEN' && loiRaCuoi.lyDo === 'NGUOI_TRA_LOI_KHONG_RO') lyDoDungNhom4Ca = 'nguoiTraLoiKhongRo';
          else if (loiRaCuoi.loai === 'CHUYEN_GIA' && loiRaCuoi.lyDo === 'CHUA_DU_CAN_CU') lyDoDungNhom4Ca = 'chuaDuCanCu';
          else if (loiRaCuoi.loai === 'CHUYEN_GIA' && loiRaCuoi.lyDo === 'KHONG_UNG_VIEN') lyDoDungNhom4Ca = 'hetUngVien';
          else lyDoDungNhom4Ca = 'khac';
        }
        const { nhom4NoiDung, pn6NoiDung, nutDungCuoi } = rutThongTinDungSau(soCa, kqBoDiBacCuoi);
        const nhom4Hints = [nhom4NoiDung, ca.maDung ? String(ca.maDung).slice(0, 4) : null].filter(Boolean);
        const soUngVien8ConSong = demUngVienLa8ConSong(soCa.ungVien?.conSong, nhom4Hints, bangLa8);
        const demTheoLoai = { cauMo: 0, nhanDang: 0, cayBieu: 0, s8Bac4: 0, khac: 0 };
        const luotCauMo = [];
        const luotNhanDang = [];
        const luotCayBieu = [];
        for (const l of lichSuLuotCa) {
          demTheoLoai[l.loai] = (demTheoLoai[l.loai] || 0) + 1;
          if (l.loai === 'cauMo') luotCauMo.push(l.luot);
          else if (l.loai === 'nhanDang') luotNhanDang.push(l.luot);
          else if (l.loai === 'cayBieu') luotCayBieu.push(l.luot);
        }
        const chiTietChuaDuCanCu = lyDoDungNhom4Ca === 'chuaDuCanCu'
          ? {
              coChe: (kqBoDiBacCuoi?.trangThai === 'CHOT' && kqBoDiBacCuoi?.doiChieuTienLe?.reviewNeeded === true)
                ? 'REVIEW_TIEN_LE_HA_CHOT'
                : 'CHUA_TOI_LA_HOAC_KIEM_VET',
              bdbTrangThai: kqBoDiBacCuoi?.trangThai || null,
              bdbMaChot: kqBoDiBacCuoi?.maChot || null,
              khopMaDung8So: Boolean(ca.maDung && kqBoDiBacCuoi?.maChot === ca.maDung),
              hopDongStatus: kqBoDiBacCuoi?.hopDongKetQua?.status || null,
              reviewTienLe: Boolean(kqBoDiBacCuoi?.doiChieuTienLe?.reviewNeeded),
              kiemVetDat: kqBoDiBacCuoi?.kiemVet?.dat ?? null,
            }
          : null;
        banGhiJsonlCa = {
          id: ca.id,
          maDung: ca.maDung || null,
          nhom4Dung: ca.maDung ? String(ca.maDung).slice(0, 4) : null,
          pn6Dung: ca.maDung ? String(ca.maDung).slice(0, 6) : null,
          trangThai: trangThaiCa,
          giuNhomDung: ketCucCa === 'giuDuoc',
          dung8So: dung8SoCa,
          viTriThuTuDoc: viTriIdx >= 0 ? viTriIdx + 1 : null,
          daToiNhom4Dung: daToiNhom4DungCa,
          loaiLoiRa: loiRaCuoi?.loai || null,
          lyDoLoiRa: loiRaCuoi?.lyDo || null,
          lyDoDung: lyDoDungNhom4Ca,
          nhom4NoiDung,
          pn6NoiDung,
          nutDungCuoi,
          bacDung: bacDungCuoi ?? xacDinhBacDungTuVet(soCa),
          soUngVienConSong: Array.isArray(soCa.ungVien?.conSong) ? soCa.ungVien.conSong.length : 0,
          soUngVien8ConSong,
          soLuotDaDung: lichSuLuotCa.length,
          luotCauMo,
          luotNhanDang,
          luotCayBieu,
          luotTheoLoai: demTheoLoai,
          ...(chiTietChuaDuCanCu ? { chiTietChuaDuCanCu } : {}),
        };
        danhSachKetQuaCa.push(banGhiJsonlCa);
      } else {
        danhSachKetQuaCa.push({
          id: ca.id,
          trangThai: trangThaiCa,
          giuNhomDung: ketCucCa === 'giuDuoc',
          dung8So: dung8SoCa,
          viTriThuTuDoc: viTriIdx >= 0 ? viTriIdx + 1 : null,
        });
      }
      if (laCoDieuKienLotCa) {
        await phanLoaiCaCoDieuKienLotGhepChuoi(tkGhepChuoi, {
          ca,
          moDau: moDauThongKe,
          rLap: rLapThongKe,
          soCa,
          loiRaCuoi,
          cauHoiTrongCa,
          boKenh,
          pheuFn: pheuCa,
        });
      }
    }

    if (choNhomDung && loiRaCuoi.loai !== 'CHOT') {
      if (oChuong) oChuong[`dungBac${bacDungCuoi}`] += 1;
      const oBac = soLieu.dungTheoBac[String(bacDungCuoi)];
      const nguyenNhan = nguyenNhanDung;
      oBac.tong += 1;
      oBac[nguyenNhan] += 1;
      if (nguyenNhan === 'hetCauDeHoi') {
        const coMoHoKhongLuaChon = (soCa.cauCoTheHoi || []).some((c) => c && c.loaiCau === 'DU_KIEN' && (!Array.isArray(c.luaChon) || c.luaChon.length < 2));
        if (coMoHoKhongLuaChon) oBac.chiTietHetCau.cauMoHoKhongLuaChon += 1;
        else oBac.chiTietHetCau.rongHoacDaHoiHet += 1;
      } else if (nguyenNhan === 'chuaDuCanCu') {
        if (kqBoDiBacCuoi?.trangThai === 'CHOT' && kqBoDiBacCuoi?.kiemVet?.dat === true) oBac.chiTietChuaDuCanCu.reviewTienLe += 1;
        else oBac.chiTietChuaDuCanCu.chuaDatKiemVetHoacLa += 1;
      }
      ghiMauDung(nguyenNhan, {
        id: ca.id,
        maDung: ca.maDung,
        bacDung: bacDungCuoi,
        chuong: maChuong,
        nhom4: nhom4ChoSan,
        nutCuoi: kqBoDiBacCuoi?.nutHienTai || soCa.vet.at(-1)?.chon || null,
        lyDo: loiRaCuoi.lyDo || loiRaCuoi.loai,
        ten: ca.loiMoDau,
      });
    }

    const kb = kiemTraBacChungMinh(soCa, ca);
    if (kb.bac >= 4) {
      if (kb.dung === false) {
        soLieu.bacSai += 1;
        ghiMau('bacSai', { id: ca.id, bac: kb.bac, maDung: ca.maDung, nutCuoi: soCa.vet.at(-1)?.chon, ten: ca.loiMoDau }, bacDungCuoi);
      } else {
        if (kb.bac >= 4) soLieu.bacDung4 += 1;
        if (kb.bac >= 6) soLieu.bacDung6 += 1;
        if (kb.bac === 8) soLieu.bacDung8 += 1;
      }
    }
    if (tenMoHinhNhan) {
      const chotSaiCa = soLieu.chotSai - chotSaiTruocCa;
      if (chotSaiCa > 0) {
        if (soLieu.traLoiLech - traLoiLechTruocCa > 0) soLieu.chotSaiCoTraLoiLech += chotSaiCa;
        else soLieu.chotSaiKhongLech += chotSaiCa;
      }
    }
    ghiDongKetQuaJsonl(banGhiJsonlCa || {
      id: ca.id,
      maDung: ca.maDung || null,
      nhom4Dung: ca.maDung ? String(ca.maDung).slice(0, 4) : null,
      pn6Dung: ca.maDung ? String(ca.maDung).slice(0, 6) : null,
      trangThai: trangThaiCa,
      giuNhomDung: ketCucCa === 'giuDuoc',
      dung8So: dung8SoCa,
      loaiLoiRa: loiRaCuoi?.loai || null,
      lyDoLoiRa: loiRaCuoi?.lyDo || null,
      bacDung: bacDungCuoi ?? xacDinhBacDungTuVet(soCa),
    });
  }

  if (batCauS8 && soLieu.thongKeCauS8) {
    soLieu.thongKeCauS8.nhom4KhongCoCau = sapXepDemKhongCoCau(demNhom4KhongCoCauS8, 'nhom4');
    soLieu.thongKeCauS8.pn6KhongCoCau = sapXepDemKhongCoCau(demPn6KhongCoCauS8, 'pn6');
    if (ttCayBieuS8) {
      const cayBieu = chotThongKeCayBieuS8(ttCayBieuS8);
      soLieu.thongKeCauS8.soNutCayBieu = cayBieu.soNutCayBieu;
      soLieu.thongKeCauS8.soNutCayBieuCoCauS8DeHon = cayBieu.soNutCayBieuCoCauS8DeHon;
      soLieu.thongKeCauS8.soCaGapCayBieu = cayBieu.soCaGapCayBieu;
      soLieu.thongKeCauS8.soCaCayBieuCoCauS8DeHon = cayBieu.soCaCayBieuCoCauS8DeHon;
      soLieu.thongKeCauS8.cayBieu = cayBieu;
    }
  }
  if (tkGhepChuoi) {
    soLieu.thongKeGhepChuoi = chotThongKeGhepChuoi(tkGhepChuoi);
  }
  if (cauHinhKenhNhung) {
    soLieu.kenhNhung = `${cauHinhKenhNhung.cach}:${cauHinhKenhNhung.k}`;
  }
  if (batBoKhuonMau) soLieu.boKhuonMau = true;
  if (batKhongBacDaGiaTri) soLieu.khongBacDaGiaTri = true;
  if (cauHinhCauTimDai) soLieu.cauTimDai = cheDoCauTimDai;
  if (danhSachKetQuaCa && ghiKetQuaCa) {
    const outObj = {
      meta: {
        bo,
        nguoi,
        kenhNhung: soLieu.kenhNhung || 'tat',
        ...(batBoKhuonMau ? { boKhuonMau: true } : {}),
        ...(batKhongBacDaGiaTri ? { khongBacDaGiaTri: true } : {}),
        ...(cauHinhCauTimDai ? { cauTimDai: cheDoCauTimDai } : {}),
        soCa: danhSachKetQuaCa.length,
        viTriTrungVi: soLieu.thongKeGhepChuoi?.viTriTrungVi || null,
      },
      ca: danhSachKetQuaCa,
    };
    fs.mkdirSync(path.dirname(ghiKetQuaCa), { recursive: true });
    fs.writeFileSync(ghiKetQuaCa, JSON.stringify(outObj));
  }
  if (danhSachKetQuaCa && soSanhNen) {
    const nenRaw = typeof soSanhNen === 'string'
      ? JSON.parse(fs.readFileSync(soSanhNen, 'utf8'))
      : soSanhNen;
    const nenMap = new Map((nenRaw?.ca || []).map((x) => [x.id, x]));
    const giup = [];
    const hai = [];
    let giupTuLot = 0;
    let giupTuChuyenGia = 0;
    let haiSangLot = 0;
    let haiSangChuyenGia = 0;
    let giup8So = 0;
    let hai8So = 0;
    const dsViTriNen = [];
    for (const nay of danhSachKetQuaCa) {
      const cu = nenMap.get(nay.id);
      if (!cu) continue;
      dsViTriNen.push(cu.viTriThuTuDoc == null ? 41 : cu.viTriThuTuDoc);
      if (!cu.giuNhomDung && nay.giuNhomDung) {
        giup.push({ id: nay.id, tu: cu.trangThai, sang: nay.trangThai, vtTruoc: cu.viTriThuTuDoc, vtSau: nay.viTriThuTuDoc });
        if (cu.trangThai === 'coDieuKienLot') giupTuLot += 1;
        else giupTuChuyenGia += 1;
      } else if (cu.giuNhomDung && !nay.giuNhomDung) {
        hai.push({ id: nay.id, tu: cu.trangThai, sang: nay.trangThai, vtTruoc: cu.viTriThuTuDoc, vtSau: nay.viTriThuTuDoc });
        if (nay.trangThai === 'coDieuKienLot') haiSangLot += 1;
        else haiSangChuyenGia += 1;
      }
      if (!cu.dung8So && nay.dung8So) giup8So += 1;
      else if (cu.dung8So && !nay.dung8So) hai8So += 1;
    }
    const trungViTruocSo = tinhTrungViSo(dsViTriNen);
    soLieu.soSanhNen = {
      tongSoSanh: dsViTriNen.length,
      giup: giup.length,
      giupTuLot,
      giupTuChuyenGia,
      hai: hai.length,
      haiSangLot,
      haiSangChuyenGia,
      rong: giup.length - hai.length,
      giup8So,
      hai8So,
      viTriTrungViTruoc: trungViTruocSo != null && trungViTruocSo > 40 ? '>40' : trungViTruocSo,
      viTriTrungViSau: soLieu.thongKeGhepChuoi?.viTriTrungVi?.trungViToanBo ?? null,
      mauGiup: giup.slice(0, 10),
      mauHai: hai.slice(0, 10),
    };
  }
  if (tkDocMoDau) {
    soLieu.docMoDau = true;
    soLieu.thongKeDocMoDau = tkDocMoDau;
  }

  if (tkGopBacCay) {
    soLieu.gopBacCay = chotThongKeGopBacCay(tkGopBacCay);
  }
  const phanBoLuotThuc = { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6+': 0 };
  for (const n of dsLuotThucHoi) {
    if (n >= 6) phanBoLuotThuc['6+'] += 1;
    else phanBoLuotThuc[String(Math.max(0, n))] += 1;
  }
  soLieu.thongKeLuotThucHoi = {
    tranLuot: tranLuotOpt ?? 4,
    ...(tranLuotRiengOpt ? { tranLuotRieng: tranLuotRiengOpt } : {}),
    mienLuotHoiMo: batMienLuotHoiMo,
    phanBo: phanBoLuotThuc,
    trungVi: tinhTrungVi(dsLuotThucHoi),
    soCaTu5LuotTroLen: dsLuotThucHoi.filter((n) => n >= 5).length,
  };
  soLieu.dieuPhoi = dieuPhoi;
  soLieu.ms = Date.now() - t0;
  const dungCongKhachMoHinh = Boolean(congKhachMoHinh && tenMoHinhNhan);
  if (dungCongKhachMoHinh) soLieu.cong = 'khach-mo-hinh';
  const dat = (dungCongKhachMoHinh ? soLieu.chotSaiKhongLech === 0 : soLieu.chotSai === 0)
    && soLieu.treo === 0
    && soLieu.cauThamChieu === 0
    && soLieu.duKienKhongBangChung === 0;

  return {
    dat,
    soLieu,
    danhSachLoi,
    ...(danhSachMauDung ? { danhSachMauDung } : {}),
    ...(danhSachMauLoaiMaCu ? { danhSachMauLoaiMaCu } : {}),
  };
}

export function inBaoCao({ dat, soLieu, danhSachLoi, danhSachMauDung = null, danhSachMauLoaiMaCu = null }) {
  console.log('=== THUOC DO HOI THOAI S7 ===');
  const tepChoNhomDung = soLieu.choNhomDung
    ? ` | choNhomDung=true | giuMaCu=${Boolean(soLieu.giuMaCu)}${soLieu.cauS8 ? ' | cauS8=true' : ''} | loaiMa8DaDoi=${soLieu.soCaLoaiMa8DaDoi} | truocLoc=${soLieu.soCaGocTruocLoc}`
    : '';
  // Dòng đầu chỉ mang `dieuPhoi=` khi chọn bộ điều phối khác mặc định, để đầu ra của lệnh không tuỳ chọn trùng với bản trước.
  console.log(`${soLieu.dieuPhoi && soLieu.dieuPhoi !== 'bo-di-bac' ? `dieuPhoi=${soLieu.dieuPhoi} | ` : ''}bo=${soLieu.bo} | nguoi=${soLieu.nguoi} | moDauDayDu=${soLieu.moDauDayDu} | tatKiemBangChung=${soLieu.tatKiemBangChung}${tepChoNhomDung} | soCa=${soLieu.soCa}/${soLieu.tongBo} | ms=${soLieu.ms}`);
  console.log('--- Bon so bat buoc bang 0 ---');
  console.log(`chotSai=${soLieu.chotSai} | treo=${soLieu.treo} | cauThamChieu=${soLieu.cauThamChieu} | duKienKhongBangChung=${soLieu.duKienKhongBangChung}`);
  if (soLieu.boThuSach || soLieu.tienLeCuoi) {
    console.log(`boThuSach=${soLieu.boThuSach || 'khong'} | tienLeCuoi=${soLieu.tienLeCuoi || 'khong'}${Array.isArray(soLieu.khoLoc) ? ` | khoLoc=${soLieu.khoLoc.join(',')}` : ''}`);
  }
  if (soLieu.pheu5Dao) {
    console.log(`pheu=5-dao | bundleSha=${String(soLieu.pheu5Dao.bundleSha || '').slice(0, 12)} | soLuot=${soLieu.pheu5Dao.soLuot} | soLuotRong=${soLieu.pheu5Dao.soLuotRong}`);
  }
  if (soLieu.hoSo5Dao) {
    console.log(`hoSo=5-dao | soTui=${soLieu.hoSo5Dao.soTui} | soTuiDoc=${soLieu.hoSo5Dao.soTuiDoc}`);
  }
  if (soLieu.tep5Dao) {
    const t = soLieu.tep5Dao;
    console.log(`tep=5-dao | donVi=${t.theoNhom ? 'nhom' : 'chuong'}${t.top ? ` top=${t.top}` : ''} | soCa=${t.soCa} | soLuot=${t.soLuot} | soLuotThieu=${t.soLuotThieu} | docTheoKhoa=${t.soDocTheoKhoa} | phu=${t.soPhu} | thieu=${t.soThieu} | thieuTheoLoai=${JSON.stringify(t.thieuTheoLoai)}`);
    console.log(`tep=5-dao | donViNap=${t.soDonViNap} (${t.mbDonViNap} MB, ${JSON.stringify(t.mbNapTheoLoai)}) | MBDaDocTheoKhoa=${t.mbDocTheoKhoa} | MBMoiCaLanh trungVi=${t.mbMoiCaTrungVi} lonNhat=${t.mbMoiCaLonNhat} | toanCuc: soDoc=${t.soDocToanCuc} soTep=${t.soTepToanCuc} MB=${t.mbToanCuc}`);
  }
  if (soLieu.doCpu) {
    const c = soLieu.doCpu;
    console.log(`cpu=cua | soLuot=${c.soLuot} | msTrungVi=${c.trungVi} | p90=${c.p90} | p99=${c.p99} | lonNhat=${c.lonNhat} | luotDau=${c.luotDau} | tongGiay=${c.tongGiay} | tren10ms=${c.soLuotTren10ms} | tren1s=${c.soLuotTren1s} | pheuGiay=${c.pheuGiay} | heapMB=${c.heapMB} | rssMB=${c.rssMB}`);
  }
  if (soLieu.tepGoi) {
    const g = soLieu.tepGoi;
    console.log(`tepGoi=dao-4 | soTep=${g.soTep} | soDong=${g.soDong} | MB=${g.mb} | soDocNgoaiGoi=${g.soNgoaiGoi} | ngoaiGoi=${JSON.stringify(g.ngoaiGoi)}`);
  }
  if (soLieu.chu5Dao) {
    console.log(`chu=5-dao | soLuot=${soLieu.chu5Dao.soLuot} | soThieu=${soLieu.chu5Dao.soThieu} | soLech=${soLieu.chu5Dao.soLech} | thieuTheoLoai=${JSON.stringify(soLieu.chu5Dao.thieuTheoLoai)}`);
  }
  if (soLieu.moHinhGoi) {
    const m = soLieu.moHinhGoi;
    console.log(`moHinh | ten=${m.tenMoHinh} | goi=${m.goi} | thanhCong=${m.thanhCong} | loi=${m.loi}${m.cho429Giay ? ` | cho429Giay=${m.cho429Giay}` : ''}${m.thamSoGui ? ` | thamSoGui=${JSON.stringify(m.thamSoGui)}` : ''}${m.loiDauTien ? ` | loiDauTien=${m.loiDauTien}` : ''}`);
  }
  if (soLieu.ketQuaJsonl) {
    const kq = soLieu.ketQuaJsonl;
    console.log(`ketQuaJsonl | tep=${kq.tep} | daXongTruoc=${kq.daXongTruoc} | boQuaResume=${kq.boQuaResume} | daGhiMoi=${kq.daGhiMoi} | boQuaDoLoiMoHinh=${kq.boQuaDoLoiMoHinh}`);
    if (kq.daXongTruoc > 0) {
      console.log(`CANH BAO TONG MOT PHAN: da bo qua ${kq.daXongTruoc} ca co san trong jsonl; chi so tren day chi tinh ${kq.daGhiMoi} ca moi. Chay --tong-tu-jsonl=${kq.tep} de cong du ca lo.`);
    }
  }
  console.log('--- Ket qua ---');
  console.log(`chotDung=${soLieu.chotDung} | coDieuKienChua=${soLieu.coDieuKienChua} | coDieuKienLot=${soLieu.coDieuKienLot} | chuyenGia=${soLieu.chuyenGia} ${JSON.stringify(soLieu.chuyenGiaTheoLyDo)} | thuLai=${soLieu.thuLai}`);
  console.log(`bacDung4=${soLieu.bacDung4} | bacDung6=${soLieu.bacDung6} | bacDung8=${soLieu.bacDung8} | bacSai=${soLieu.bacSai}`);
  if (soLieu.nhanDangNhom) {
    console.log('--- Nhan dang nhom (khe uoc S9: G10, G11, G13) ---');
    console.log(`motMaDung=${soLieu.nhanDangNhom.motMaDung} | motMaSai=${soLieu.nhanDangNhom.motMaSai} | hoiNhanDang=${soLieu.nhanDangNhom.soCauHoi} | khachChonNhom=${soLieu.nhanDangNhom.khachChonNhom} | khachNoiKhongMoTaNao=${soLieu.nhanDangNhom.khachNoiKhong} | mauThuanNhanDang=${soLieu.chuyenGiaTheoLyDo.MAU_THUAN_NHAN_DANG_NHOM || 0}${soLieu.nhanDangNhom.xacNhanMotNhom ? ' | xacNhanMotNhom=true' : ''}${soLieu.nhanDangNhom.xacNhanLechChuong ? ` | xacNhanLechChuong=true | hoiXacNhanLech=${soLieu.nhanDangNhom.hoiXacNhanLech}` : ''}${soLieu.nhanDangNhom.loiThoatCayBieu ? ` | loiThoatCayBieu=true | khachThoatCayBieu=${soLieu.nhanDangNhom.khachThoatCayBieu} | bacNhomNhanDang=${soLieu.nhanDangNhom.bacNhomNhanDang}` : ''}`);
    if (soLieu.soCaLoaiMa8DaDoiGhepChuoi != null) console.log(`boMaCu: da bo ${soLieu.soCaLoaiMa8DaDoiGhepChuoi} ca co ma 8 so khong con trong bieu hien hanh`);
  }
  if (soLieu.hoiMoBuoc0) {
    const hm = soLieu.hoiMoBuoc0;
    console.log('--- Cau hoi mo Buoc 0 (khe uoc S9: G12) ---');
    console.log(`phuongAn=${hm.phuongAn} | soCauMoDaHoi=${hm.soCauMoDaHoi} | soCaTraLoiMoCoNghia=${hm.soCaTraLoiMoCoNghia} | soCaDoiThuTuDocSauCauMo=${hm.soCaDoiThuTuDocSauCauMo} | soCaNhomDungVao5DauNhoCauMo=${hm.soCaNhomDungVao5DauNhoCauMo} | phanBoLuotHoi=${JSON.stringify(hm.phanBoLuotHoi)}`);
  }
  if (soLieu.gopBacCay) {
    const gb = soLieu.gopBacCay;
    console.log('--- Gop bac cay bieu (#3103) ---');
    console.log(`tranN=${gb.tranN} | phanBoLuotHoi=${JSON.stringify(gb.phanBoLuotHoi)} | soCauCayBieu=${gb.soCauCayBieu} | soCauDaGopBac=${gb.soCauDaGopBac}`);
    console.log(`soLuaChonMoiCau=${JSON.stringify(gb.soLuaChonMoiCau)} | soLuaChonCauCayBieu=${JSON.stringify(gb.soLuaChonCauCayBieu)}`);
    console.log(`doDaiNhanMoiCau=${JSON.stringify(gb.doDaiNhanMoiCau)} | doDaiNhanCauCayBieu=${JSON.stringify(gb.doDaiNhanCauCayBieu)}`);
    console.log(`dungNhom4ChuaToiMotMa8=${JSON.stringify(gb.dungNhom4ChuaToiMotMa8)}`);
  }
  if (soLieu.thongKeLuotThucHoi && (soLieu.thongKeLuotThucHoi.tranLuot !== 4 || soLieu.thongKeLuotThucHoi.tranLuotRieng || soLieu.thongKeLuotThucHoi.mienLuotHoiMo || soLieu.gopBacCay || soLieu.hoiMoBuoc0)) {
    const lt = soLieu.thongKeLuotThucHoi;
    console.log('--- Ngan sach luot thuc hoi (#3116) ---');
    console.log(`tranLuot=${lt.tranLuot}${lt.tranLuotRieng ? ` | tranLuotRieng=${lt.tranLuotRieng.dau}:${lt.tranLuotRieng.cay}` : ''} | mienLuotHoiMo=${lt.mienLuotHoiMo} | trungVi=${lt.trungVi} | tu5LuotTroLen=${lt.soCaTu5LuotTroLen} | phanBo=${JSON.stringify(lt.phanBo)}`);
  }
  if (soLieu.tienLeLechMa) {
    const tl = soLieu.tienLeLechMa;
    console.log(`--- Tien le lech ma (#3116 Viec B) ---`);
    console.log(`tong=${tl.tong} | coMaDung=${tl.coMaDung} | khongCoMaDung=${tl.khongCoMaDung} | dungTheoMaLuat=${tl.dungTheoMaLuat} | dungNhoMaTienLe=${tl.dungNhoMaTienLe}`);
  }
  if (soLieu.tuTraLoiThongSo) {
    const tt = soLieu.tuTraLoiThongSo;
    console.log(`--- Tu tra loi thong so T2 (#3127) ---`);
    console.log(`soCaApDung=${tt.soCaApDung} | soLuotTietKiem=${tt.soLuotTietKiem} | theoTruc=${JSON.stringify(tt.theoTruc)}`);
  }
  console.log('--- Cau hoi ---');
  console.log(`tongCauHoi=${soLieu.tongCauHoi} | phanBo=${JSON.stringify(soLieu.phanBoCauHoi)} | cauThua=${soLieu.cauThua} | cauHoiLai=${soLieu.cauHoiLai} | cauBay=${soLieu.cauBay} | cauKhongRo=${soLieu.cauKhongRo}`);
  if (soLieu.nguoi.startsWith('MO_HINH')) {
    console.log(`traLoiLech=${soLieu.traLoiLech} | bangChungBiBac=${soLieu.bangChungBiBac} | chotSaiCoTraLoiLech=${soLieu.chotSaiCoTraLoiLech ?? 0} | chotSaiKhongLech=${soLieu.chotSaiKhongLech ?? 0} | cong=${soLieu.cong || 'mac-dinh'}`);
  }
  if (soLieu.choNhomDung && soLieu.dungTheoBac) {
    console.log('--- Ca dung o bac nao (khong CHOT) ---');
    for (const b of ['4', '6', '8']) {
      console.log(`  bac${b}: ${JSON.stringify(soLieu.dungTheoBac[b])}`);
    }
  }
  if (soLieu.choNhomDung && soLieu.theoNhomChuong) {
    console.log('--- Theo nhom chuong (10 chuong co lop di bang vs 87 chuong con lai) ---');
    console.log(`  coLopDiBang10: ${JSON.stringify(soLieu.theoNhomChuong.coLopDiBang10)}`);
    console.log(`  conLai87: ${JSON.stringify(soLieu.theoNhomChuong.conLai87)}`);
  }
  for (const [nhom, ds] of Object.entries(danhSachLoi)) {
    if (!ds.length) continue;
    console.log(`--- 20 ca dau nhom ${nhom} (${ds.length} mau in) ---`);
    for (const item of ds) console.log(`  ${JSON.stringify(item)}`);
  }
  if (soLieu.choNhomDung && danhSachMauDung) {
    for (const [nhom, ds] of Object.entries(danhSachMauDung)) {
      if (!ds.length) continue;
      console.log(`--- 20 ca dau nhom dung ${nhom} (${ds.length} mau in) ---`);
      for (const item of ds) console.log(`  ${JSON.stringify(item)}`);
    }
  }
  if (soLieu.choNhomDung && Array.isArray(danhSachMauLoaiMaCu) && danhSachMauLoaiMaCu.length) {
    console.log(`--- 20 ca dau loaiMa8DaDoi (${danhSachMauLoaiMaCu.length} mau in) ---`);
    for (const item of danhSachMauLoaiMaCu) console.log(`  ${JSON.stringify(item)}`);
  }
  if (soLieu.cauS8 && soLieu.thongKeCauS8) {
    const tk = soLieu.thongKeCauS8;
    console.log('--- Thong ke cua cau hoi S8 (#3054) ---');
    for (const ten of ['bac4', 'bac6', 'tong']) {
      console.log(`  ${ten}: ${JSON.stringify(tk[ten])}`);
    }
    if (tk.mauMaDungBiLoai.length) {
      console.log(`--- S8 mau maDung bi loai (${tk.mauMaDungBiLoai.length} mau in) ---`);
      for (const item of tk.mauMaDungBiLoai) console.log(`  ${JSON.stringify(item)}`);
    }
    if (tk.mauMatMaDungImLang.length) {
      console.log(`--- S8 mau mat maDung sau S8 (${tk.mauMatMaDungImLang.length} ca) ---`);
      for (const item of tk.mauMatMaDungImLang) console.log(`  ${JSON.stringify(item)}`);
    }
    console.log(`  nhom4KhongCoCau (${tk.nhom4KhongCoCau.length} nhom): ${JSON.stringify(tk.nhom4KhongCoCau)}`);
    console.log(`  pn6KhongCoCau (${tk.pn6KhongCoCau.length} pn6): ${JSON.stringify(tk.pn6KhongCoCau)}`);
    if (tk.cayBieu) {
      const cb = tk.cayBieu;
      console.log('--- So sanh S8 de tra loi hon CAY_BIEU (#3054 sau #3061) ---');
      console.log(`  tongQuan: soNutCayBieu=${cb.soNutCayBieu} | soNutCayBieuCoCauS8DeHon=${cb.soNutCayBieuCoCauS8DeHon} | soCaGapCayBieu=${cb.soCaGapCayBieu} | soCaCayBieuCoCauS8DeHon=${cb.soCaCayBieuCoCauS8DeHon}`);
      for (const ten of ['bac4', 'bac6', 'tong']) {
        console.log(`  cayBieu.${ten}: ${JSON.stringify(cb[ten])}`);
      }
      console.log(`  phanBoLuotS8DeHonMoiCa=${JSON.stringify(cb.phanBoLuotS8DeHonMoiCa)} | cauBay=${cb.cauBayS8} (trong=${cb.cauBayTrongPhamVi}, ngoai=${cb.cauBayNgoaiPhamVi}) | maDungBiS8Loai=${cb.maDungBiS8Loai} | soCaGiuMaDung=${cb.soCaGiuMaDung}`);
      console.log(`  nhom4KhongCoCauDeHon (${cb.nhom4KhongCoCauDeHon.length}): ${JSON.stringify(cb.nhom4KhongCoCauDeHon.slice(0, 30))}`);
      console.log(`  pn6KhongCoCauDeHon (${cb.pn6KhongCoCauDeHon.length}): ${JSON.stringify(cb.pn6KhongCoCauDeHon.slice(0, 30))}`);
    }
  }
  if (soLieu.dieuPhoi === 'ghep-chuoi' && soLieu.thongKeGhepChuoi) {
    inBaoCaoGhepChuoi(soLieu.thongKeGhepChuoi, soLieu.coDieuKienLot, soLieu.soSanhNen, soLieu.kenhNhung);
  }
  if (soLieu.docMoDau && soLieu.thongKeDocMoDau) {
    const td = soLieu.thongKeDocMoDau;
    console.log('--- Doc du kien tu loi mo dau (#3072) ---');
    console.log(`soCaCoDoc=${td.soCaCoDoc} | soDuKienDocDuoc=${td.soDuKienDocDuoc} | khopTienTri=${td.soCaDocKhopTienTri} | docSaiSoVoiTienTri=${td.docSaiSoVoiTienTri} | docNgoaiPhamViMaDung=${td.docNgoaiPhamViMaDung} | docLoaiMaDungKhiBay=${td.docLoaiMaDungKhiBay}`);
    if (td.mauDocSai.length) {
      console.log(`--- 30 ca dau docSaiSoVoiTienTri (${td.mauDocSai.length} mau in) ---`);
      for (const m of td.mauDocSai) console.log(`  ${JSON.stringify(m)}`);
    }
    if (td.mauDocLoaiMaDung.length) {
      console.log(`--- 20 ca dau docLoaiMaDungKhiBay (${td.mauDocLoaiMaDung.length} mau in) ---`);
      for (const m of td.mauDocLoaiMaDung) console.log(`  ${JSON.stringify(m)}`);
    }
    if (td.mauDocDung.length) {
      console.log(`--- 20 ca dau doc dung (${td.mauDocDung.length} mau in) ---`);
      for (const m of td.mauDocDung) console.log(`  ${JSON.stringify(m)}`);
    }
  }
  console.log(dat
    ? (soLieu.cong === 'khach-mo-hinh' ? 'PASS thuoc-do-hoi-thoai (khach-mo-hinh: chotSaiKhongLech=0)' : 'PASS thuoc-do-hoi-thoai (bon so bat buoc bang 0)')
    : 'FAIL thuoc-do-hoi-thoai (co so bat buoc khac 0)');
}

function inBaoCaoGhepChuoi(tk, coDieuKienLot, soSanhNen = null, kenhNhung = null) {
  console.log('--- Vi tri nhom dung trong thu tu doc cua pheu (lapCacTruongHop, #3056) ---');
  for (const k of ['dungDau', 'thu2Den5', 'thu6Den40', 'khongCo']) {
    const r = tk.viTriTrongThuTuDoc[k];
    console.log(`  ${r.nhan}: tong=${r.tong} | giuDuoc=${r.giuDuoc} | roi=${r.roi} | chuyenGia=${r.chuyenGia}`);
  }
  if (tk.viTriTrungVi) {
    const vt = tk.viTriTrungVi;
    console.log(`  viTriTrungVi (#3112): toanBo=${vt.trungViToanBo} (p25=${vt.p25ToanBo}, p75=${vt.p75ToanBo}) | trong40=${vt.trungViTrong40} | trong5Dau=${vt.trong5Dau} | trong10Dau=${vt.trong10Dau} | trong40Dau=${vt.trong40Dau} | ngoai40=${vt.ngoai40}`);
  }
  if (soSanhNen) {
    console.log(`--- So sanh nen kenh nhung (#3112, ${kenhNhung || 'mac-dinh'}) ---`);
    console.log(`  giup=${soSanhNen.giup} (tuLot=${soSanhNen.giupTuLot}, tuChuyenGia=${soSanhNen.giupTuChuyenGia}) | hai=${soSanhNen.hai} (sangLot=${soSanhNen.haiSangLot}, sangChuyenGia=${soSanhNen.haiSangChuyenGia}) | rong=${soSanhNen.rong} | giup8So=${soSanhNen.giup8So} | hai8So=${soSanhNen.hai8So} | viTriTrungViTruoc=${soSanhNen.viTriTrungViTruoc} -> viTriTrungViSau=${soSanhNen.viTriTrungViSau}`);
    if (soSanhNen.mauHai.length) console.log(`  mauHai (${soSanhNen.mauHai.length}): ${JSON.stringify(soSanhNen.mauHai)}`);
    if (soSanhNen.mauGiup.length) console.log(`  mauGiup (${soSanhNen.mauGiup.length}): ${JSON.stringify(soSanhNen.mauGiup)}`);
  }
  console.log('--- So nhom con song cuoi cung khi nhom dung trong 5 nhom dau (#3056) ---');
  console.log(`  ${JSON.stringify(tk.soNhomConSongTop5)}`);

  const dsO = [
    ['moDauKhongNghia', 'O 1: moDauKhongNghia'],
    ['ngoaiDanhSachPheu', 'O 2: ngoaiDanhSachPheu'],
    ['ngoaiCuaSo', 'O 3: ngoaiCuaSo'],
    ['biLoaiTrongCuaSo', 'O 4: biLoaiTrongCuaSo'],
    ['khac', 'O 5: khac'],
  ];
  const tong5O = dsO.reduce((s, [k]) => s + (tk.namO[k]?.soCa || 0), 0);
  console.log(`--- Tach nguyen nhan coDieuKienLot theo 5 o (#3056): tong5O=${tong5O} | coDieuKienLot=${coDieuKienLot} ---`);
  console.log(`  quyTacMoDauKhongNghia: ${tk.quyTacMoDauKhongNghia}`);
  for (const [k, nhan] of dsO) {
    const o = tk.namO[k];
    console.log(`  [${nhan}] soCa=${o.soCa} | tongSoChuong=${o.tongSoChuong}`);
    if (k === 'ngoaiDanhSachPheu') {
      console.log(`    kenhCoKetQua=${JSON.stringify(o.kenhCoKetQua)} | coTrongLuoiHoSoVeConLai=${o.coTrongLuoiHoSoVeConLai}`);
      console.log(`    top20NhomDungDauPheu=${JSON.stringify(o.top20NhomDungDauPheu)}`);
      console.log(`    top20NhomDungDauThuTuDoc=${JSON.stringify(o.top20NhomDungDauThuTuDoc)}`);
    } else if (k === 'ngoaiCuaSo') {
      console.log(`    phanBoViTri=${JSON.stringify(o.phanBoViTri)}`);
    } else if (k === 'biLoaiTrongCuaSo') {
      console.log(`    theoNguonLoai=${JSON.stringify(o.theoNguonLoai)}`);
      console.log(`    top20CauLoaiNham=${JSON.stringify(o.top20CauLoaiNham)}`);
    }
    console.log(`    top20Chuong=${JSON.stringify(o.top20Chuong)}`);
    if (o.mau20CaDau.length) {
      console.log(`    20 ca dau (${o.mau20CaDau.length} mau in):`);
      for (const m of o.mau20CaDau) console.log(`      ${JSON.stringify(m)}`);
    }
  }
}

export function phanTichThamSo(argv) {
  const lay = (ten) => {
    const found = argv.find((a) => a.startsWith(`--${ten}=`));
    return found ? found.slice(ten.length + 3) : null;
  };
  const bo = lay('bo') || 'thu-sach-hai-phan';
  const nguoi = lay('nguoi') || NGUOI_GIA_LAP.IM_LANG;
  const buocRaw = lay('buoc');
  const buoc = buocRaw ? Math.max(1, Number(buocRaw) || 1) : (bo === '4so-phan-van' ? 1 : 4);
  const gioiHan = Math.max(0, Number(lay('gioi-han')) || 0);
  const moDauDayDu = argv.includes('--mo-dau-day-du');
  const tatKiemBangChung = argv.includes('--tat-kiem-bang-chung');
  const dieuPhoi = lay('dieu-phoi') || 'bo-di-bac';
  const docMoDau = argv.includes('--doc-mo-dau');
  const choNhomDung = argv.includes('--cho-nhom-dung');
  const giuMaCu = argv.includes('--giu-ma-cu');
  const cauS8 = argv.includes('--cau-s8');
  const nhanDangNhom = argv.includes('--nhan-dang-nhom');
  const xacNhanMotNhom = argv.includes('--xac-nhan-mot-nhom');
  const xacNhanLechChuong = argv.includes('--xac-nhan-lech-chuong');
  const loiThoatCayBieu = argv.includes('--loi-thoat-cay-bieu');
  const hoiMoBuoc0 = argv.includes('--hoi-mo-buoc-0');
  const hoiMoNgayKhiKhongNghia = argv.includes('--hoi-mo-ngay-khi-khong-nghia');
  const boMaCu = argv.includes('--bo-ma-cu');
  const gopBacCay = chuanTranGopBacCay(lay('gop-bac-cay') ?? lay('gop-bac'));
  const kenhNhung = lay('kenh-nhung');
  const ghiKetQuaCa = lay('ghi-ket-qua-ca');
  const ketQuaJsonl = lay('ket-qua-jsonl');
  const tongTuJsonl = lay('tong-tu-jsonl');
  const nguoiLaMoHinh = nguoi === NGUOI_GIA_LAP.MO_HINH || nguoi.startsWith(`${NGUOI_GIA_LAP.MO_HINH}:`);
  const congKhachMoHinh = argv.includes('--cong-khach-mo-hinh');
  const congChuan = argv.includes('--cong-chuan');
  if (congKhachMoHinh && !tongTuJsonl && !nguoiLaMoHinh) {
    throw new Error('--cong-khach-mo-hinh chỉ dùng cùng --tong-tu-jsonl=<tệp> hoặc --nguoi=MO_HINH:<tên>');
  }
  const soSanhNen = lay('so-sanh-nen');
  const boKhuonMau = argv.includes('--bo-khuon-mau');
  const khongBacDaGiaTri = argv.includes('--khong-bac-da-gia-tri');
  const cauTimDaiRaw = lay('cau-tim-dai');
  const cauTimDai = cauTimDaiRaw != null ? phanTichCauTimDai(cauTimDaiRaw) : argv.includes('--cau-tim-dai');
  const tranLuotRaw = lay('tran-luot');
  const tranLuot = tranLuotRaw != null ? phanTichTranLuot(tranLuotRaw) : null;
  const tranLuotRiengRaw = lay('tran-luot-rieng');
  const tranLuotRieng = tranLuotRiengRaw != null ? phanTichTranLuotRieng(tranLuotRiengRaw) : null;
  const mienLuotHoiMo = argv.includes('--mien-luot-hoi-mo');
  const boThuSach = lay('bo-thu-sach');
  const tienLeCuoi = lay('tien-le-cuoi');
  const tienLeLechThanhDieuKien = argv.includes('--tien-le-lech-thanh-dieu-kien');
  const tuTraLoiThongSo = argv.includes('--tu-tra-loi-thong-so');
  const pheu5Dao = argv.includes('--pheu-5-dao');
  const chu5Dao = argv.includes('--chu-5-dao');
  const hoSo5Dao = argv.includes('--ho-so-5-dao');
  const tep5Dao = argv.includes('--tep-5-dao');
  if (tep5Dao && !pheu5Dao) throw new Error('--tep-5-dao cần --pheu-5-dao (đơn vị nạp trước lấy từ nhóm ứng viên của phễu 5 Đạo)');
  const tepTheoNhom = argv.includes('--tep-theo-nhom');
  if (tepTheoNhom && !tep5Dao) throw new Error('--tep-theo-nhom cần --tep-5-dao');
  const tepTop = Math.max(0, Number(lay('tep-top')) || 0);
  if (tepTop && !tepTheoNhom) throw new Error('--tep-top cần --tep-theo-nhom');
  const tepGoi = argv.includes('--tep-goi');
  const doCpu = argv.includes('--do-cpu');
  if (doCpu && !pheu5Dao) throw new Error('--do-cpu cần --pheu-5-dao (CPU phễu được trừ ra vì chạy ở các Đạo)');
  if (tepGoi && !tepTheoNhom) throw new Error('--tep-goi cần --tep-theo-nhom');
  const maxTokensMoHinh = Math.max(0, Number(lay('max-tokens-mo-hinh')) || 0);
  const chongLap = Number(lay('chong-lap')) || 0;
  const congGpuApiChat = argv.includes('--cong-gpu-api-chat');
  const json = argv.includes('--json');
  return {
    bo,
    nguoi,
    buoc,
    gioiHan,
    moDauDayDu,
    tatKiemBangChung,
    ...(maxTokensMoHinh > 0 ? { maxTokensMoHinh } : {}),
    ...(chongLap > 0 ? { chongLap } : {}),
    ...(congGpuApiChat ? { congGpuApiChat: true } : {}),
    ...(docMoDau ? { docMoDau: true } : {}),
    ...(choNhomDung ? { choNhomDung: true } : {}),
    ...(giuMaCu ? { giuMaCu: true } : {}),
    ...(choNhomDung && cauS8 ? { cauS8: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && nhanDangNhom ? { nhanDangNhom: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && nhanDangNhom && xacNhanMotNhom ? { xacNhanMotNhom: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && nhanDangNhom && xacNhanLechChuong ? { xacNhanLechChuong: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && nhanDangNhom && loiThoatCayBieu ? { loiThoatCayBieu: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && nhanDangNhom && (hoiMoBuoc0 || hoiMoNgayKhiKhongNghia) ? { hoiMoBuoc0: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && nhanDangNhom && hoiMoNgayKhiKhongNghia ? { hoiMoNgayKhiKhongNghia: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && boMaCu ? { boMaCu: true } : {}),
    ...(gopBacCay >= 2 ? { gopBacCay } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && kenhNhung ? { kenhNhung } : {}),
    ...(ghiKetQuaCa ? { ghiKetQuaCa } : {}),
    ...(ketQuaJsonl ? { ketQuaJsonl } : {}),
    ...(tongTuJsonl ? { tongTuJsonl } : {}),
    ...(congKhachMoHinh ? { congKhachMoHinh: true } : {}),
    ...(congChuan ? { congChuan: true } : {}),
    ...(soSanhNen ? { soSanhNen } : {}),
    ...(boKhuonMau ? { boKhuonMau: true } : {}),
    ...(khongBacDaGiaTri ? { khongBacDaGiaTri: true } : {}),
    ...(cauTimDai ? { cauTimDai } : {}),
    ...(tranLuot != null ? { tranLuot } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && tranLuotRieng != null ? { tranLuotRieng } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && mienLuotHoiMo ? { mienLuotHoiMo: true } : {}),
    ...(boThuSach ? { boThuSach } : {}),
    ...(tienLeCuoi ? { tienLeCuoi } : {}),
    ...(tienLeLechThanhDieuKien ? { tienLeLechThanhDieuKien: true } : {}),
    ...(dieuPhoi === 'ghep-chuoi' && tuTraLoiThongSo ? { tuTraLoiThongSo: true } : {}),
    ...(pheu5Dao ? { pheu5Dao: true } : {}),
    ...(chu5Dao ? { chu5Dao: true } : {}),
    ...(hoSo5Dao ? { hoSo5Dao: true } : {}),
    ...(tep5Dao ? { tep5Dao: true } : {}),
    ...(tepTheoNhom ? { tepTheoNhom: true } : {}),
    ...(tepTop ? { tepTop } : {}),
    ...(tepGoi ? { tepGoi: true } : {}),
    ...(doCpu ? { doCpu: true } : {}),
    ...(json ? { json: true } : {}),
    dieuPhoi,
  };
}

/**
 * Tổng hợp tệp kết quả JSONL theo từng ca.
 * opts.congKhachMoHinh = true (CLI `--cong-khach-mo-hinh`): lượt dùng khách giả lập bằng mô hình (MO_HINH:<tên>) — cổng an toàn đọc
 * `chotSaiKhongLech === 0` (máy không tự chốt sai khi khách trả lời đúng); `chotSaiCoTraLoiLech` chỉ là chỉ số sức chịu khách trả lời lệch.
 * Mặc định (không bật) cổng giữ nguyên `chotSai === 0`. Đồng thuận ở #3057 (kết quả việc #125).
 */
export function tongHopKetQuaJsonl(filePath, opts = {}) {
  const abs = path.resolve(String(filePath || ''));
  if (!abs || !fs.existsSync(abs)) {
    throw new Error(`Không tìm thấy tệp JSONL: ${abs}`);
  }
  const theoId = new Map();
  let soDongCatDo = 0;
  for (const raw of fs.readFileSync(abs, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && obj.id != null && String(obj.id).trim()) {
        theoId.set(String(obj.id), obj);
      }
    } catch {
      soDongCatDo += 1;
    }
  }
  const tong = {
    tep: abs,
    tongCa: theoId.size,
    soDongCatDo,
    chotDung: 0,
    chotSai: 0,
    coDieuKienChua: 0,
    coDieuKienLot: 0,
    chuyenGia: 0,
    thuLai: 0,
    treo: 0,
    cauThamChieu: 0,
    duKienKhongBangChung: 0,
    motMaDung: 0,
    motMaSai: 0,
    hoiXacNhanLech: 0,
    khachChonNhom: 0,
    khachNoiKhong: 0,
    giuNhomDung: 0,
    dung8So: 0,
    bangChungBiBac: 0,
    cauKhongRo: 0,
    traLoiLech: 0,
    // Tách chotSai theo người trả lời: ca có câu trả lời lệch sự thật (khách giả mô hình) với ca trả lời đúng mà vẫn chốt sai
    // (lỗi của máy). Cổng giữ nguyên chotSai === 0; hai số này để chẩn đoán (#3057 việc #125).
    chotSaiCoTraLoiLech: 0,
    chotSaiKhongLech: 0,
    theoTrangThai: {},
  };
  const dsMoHinh = new Set();
  const mapThamSoGui = new Map();
  let soDongThieuThamSoGui = 0;
  for (const r of theoId.values()) {
    const n = (k) => (Number.isFinite(Number(r[k])) ? Number(r[k]) : 0);
    if (typeof r.moHinh === 'string' && r.moHinh.trim()) dsMoHinh.add(r.moHinh.trim());
    if (r.thamSoGui && typeof r.thamSoGui === 'object') {
      mapThamSoGui.set(JSON.stringify(r.thamSoGui), r.thamSoGui);
    } else {
      soDongThieuThamSoGui += 1;
    }
    const tt = String(r.trangThai || 'khac');
    tong.theoTrangThai[tt] = (tong.theoTrangThai[tt] || 0) + 1;
    tong.chotDung += n('chotDung') || (tt === 'chotDung' ? 1 : 0);
    const chotSaiCa = n('chotSai') || (tt === 'chotSai' ? 1 : 0);
    tong.chotSai += chotSaiCa;
    if (chotSaiCa) { if (n('traLoiLech') > 0) tong.chotSaiCoTraLoiLech += chotSaiCa; else tong.chotSaiKhongLech += chotSaiCa; }
    tong.coDieuKienChua += n('coDieuKienChua') || (tt === 'coDieuKienChua' ? 1 : 0);
    tong.coDieuKienLot += n('coDieuKienLot') || (tt === 'coDieuKienLot' ? 1 : 0);
    tong.chuyenGia += n('chuyenGia') || (tt === 'chuyenGia' ? 1 : 0);
    tong.thuLai += n('thuLai') || (tt === 'thuLai' ? 1 : 0);
    tong.treo += n('treo') || (tt === 'treo' ? 1 : 0);
    tong.cauThamChieu += n('cauThamChieu');
    tong.duKienKhongBangChung += n('duKienKhongBangChung');
    tong.motMaDung += n('motMaDung');
    tong.motMaSai += n('motMaSai');
    tong.hoiXacNhanLech += n('hoiXacNhanLech');
    tong.khachChonNhom += n('khachChonNhom');
    tong.khachNoiKhong += n('khachNoiKhong');
    if (r.giuNhomDung === true) tong.giuNhomDung += 1;
    if (r.dung8So === true) tong.dung8So += 1;
    tong.bangChungBiBac += n('bangChungBiBac');
    tong.cauKhongRo += n('cauKhongRo');
    tong.traLoiLech += n('traLoiLech');
  }
  const congKhachMoHinh = opts.congKhachMoHinh === true;
  const cacThamSoGui = [...mapThamSoGui.values()];
  const cacMoHinh = [...dsMoHinh];
  const tronThamSoGui = cacThamSoGui.length > 1 || (cacThamSoGui.length >= 1 && soDongThieuThamSoGui > 0);
  const dat = (congKhachMoHinh ? tong.chotSaiKhongLech === 0 : tong.chotSai === 0)
    && tong.treo === 0
    && tong.cauThamChieu === 0
    && tong.duKienKhongBangChung === 0;
  return {
    dat,
    cong: congKhachMoHinh ? 'khach-mo-hinh' : 'mac-dinh',
    ...tong,
    ...(cacMoHinh.length ? { cacMoHinh } : {}),
    ...(cacThamSoGui.length === 1 && !tronThamSoGui ? { thamSoGui: cacThamSoGui[0] } : {}),
    ...(cacThamSoGui.length ? { cacThamSoGui } : {}),
    ...(soDongThieuThamSoGui > 0 ? { soDongThieuThamSoGui } : {}),
    ...(tronThamSoGui ? { tronThamSoGui: true } : {}),
  };
}

/** Chặn trước khi chạy trực tiếp --nguoi=MO_HINH nếu thiếu --cong-khach-mo-hinh (trừ --cho-nhom-dung --cau-s8 hoặc --cong-chuan). */
export function kiemTruocKhiChayMoHinh(opts = {}) {
  const nguoi = String(opts.nguoi || '');
  const nguoiLaMoHinh = nguoi === NGUOI_GIA_LAP.MO_HINH || nguoi.startsWith(`${NGUOI_GIA_LAP.MO_HINH}:`);
  const batCauS8 = Boolean(opts.choNhomDung && opts.cauS8);
  if (!opts.tongTuJsonl && nguoiLaMoHinh && !batCauS8 && !opts.congKhachMoHinh && !opts.congChuan) {
    throw new Error('CHẶN TRƯỚC KHI CHẠY: chạy trực tiếp --nguoi=MO_HINH bắt buộc kèm --cong-khach-mo-hinh (hoặc --cho-nhom-dung --cau-s8 / --cong-chuan) để tránh lỗi FAIL thuoc-do-hoi-thoai cuối lô do câu trả lời lệch của mô hình.');
  }
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  const opts = phanTichThamSo(process.argv.slice(2));
  if (opts.tongTuJsonl) {
    const tong = tongHopKetQuaJsonl(opts.tongTuJsonl, { congKhachMoHinh: opts.congKhachMoHinh === true });
    if (opts.json) {
      console.log(JSON.stringify(tong));
    } else {
      console.log('=== TONG HOP KET QUA TU JSONL ===');
      console.log(`tep=${tong.tep} | tongCa=${tong.tongCa}${tong.soDongCatDo ? ` | soDongCatDo=${tong.soDongCatDo}` : ''}`);
      if (tong.cacMoHinh?.length || tong.cacThamSoGui?.length) {
        console.log(`moHinh=${(tong.cacMoHinh || []).join(',')} | thamSoGui=${JSON.stringify(tong.thamSoGui || tong.cacThamSoGui || [])}`);
      }
      if (tong.tronThamSoGui) {
        console.log(`CANH BAO: tep JSONL tron ${tong.cacThamSoGui.length} cau hinh thamSoGui khac nhau (thieu=${tong.soDongThieuThamSoGui || 0}), khong nen gop so thang.`);
      }
      console.log(`chotSai=${tong.chotSai} | treo=${tong.treo} | cauThamChieu=${tong.cauThamChieu} | duKienKhongBangChung=${tong.duKienKhongBangChung}`);
      console.log(`chotDung=${tong.chotDung} | coDieuKienChua=${tong.coDieuKienChua} | coDieuKienLot=${tong.coDieuKienLot} | chuyenGia=${tong.chuyenGia} | thuLai=${tong.thuLai}`);
      console.log(`giuNhomDung=${tong.giuNhomDung} | dung8So=${tong.dung8So} | motMaDung=${tong.motMaDung} | motMaSai=${tong.motMaSai} | hoiXacNhanLech=${tong.hoiXacNhanLech} | khachChonNhom=${tong.khachChonNhom} | khachNoiKhong=${tong.khachNoiKhong}`);
      console.log(`traLoiLech=${tong.traLoiLech} | bangChungBiBac=${tong.bangChungBiBac} | cauKhongRo=${tong.cauKhongRo}`);
      console.log(`chotSaiCoTraLoiLech=${tong.chotSaiCoTraLoiLech} | chotSaiKhongLech=${tong.chotSaiKhongLech} (chotSaiKhongLech > 0 là máy chốt sai dù khách trả lời đúng)`);
      console.log(`cong=${tong.cong}${tong.cong === 'khach-mo-hinh' ? ' (chặn khi chotSaiKhongLech > 0; chotSaiCoTraLoiLech chỉ ghi số)' : ' (chặn khi chotSai > 0)'}`);
      console.log(tong.dat ? 'PASS tong-tu-jsonl' : 'FAIL tong-tu-jsonl');
    }
    process.exit(tong.dat ? 0 : 1);
  }
  kiemTruocKhiChayMoHinh(opts);
  const kq = await chayDoHoiThoai(opts);
  if (opts.json) console.log(JSON.stringify(kq));
  else inBaoCao(kq);
  const exitOk = opts.cauS8
    ? (kq.soLieu.treo === 0 && kq.soLieu.cauThamChieu === 0 && kq.soLieu.duKienKhongBangChung === 0)
    : kq.dat;
  process.exit(exitOk ? 0 : 1);
}
