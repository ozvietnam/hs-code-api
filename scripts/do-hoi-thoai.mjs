#!/usr/bin/env node
// scripts/do-hoi-thoai.mjs — Thước đo hội thoại nhiều lượt với khách giả lập (docs/van-hanh/thuoc-do-hoi-thoai.md, ADR-0018).
// Đo: IM_LANG (sàn an toàn), TIEN_TRI (trần chất lượng máy hỏi), MO_HINH:<tên> (so từng câu với TIEN_TRI).
// Tuỳ chọn --cho-nhom-dung (#3017): nạp sẵn nhóm 4 số đúng (đường T2 bộ đi bậc) để đo chặng 4 số -> 8 số không LLM.
// Chỉ đọc, không ghi vào data/ thật. Không dùng ký tự phần trăm ASCII.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { moSoCa, nhanTraLoi, kiemBangChung } = require('../lib/tri-thuc/hoi-thoai');
const { chayMotLuotHoiThoai, cungNhanhMa } = require('../lib/tri-thuc/noi-hoi-thoai-bo-di-bac');
const { chayMotLuotGhepChuoi } = require('../lib/tri-thuc/ghep-chuoi');
const { taoNguoiTraLoiGiaLap, traLoiTienTri, NGUOI_GIA_LAP } = require('../lib/tri-thuc/khach-gia-lap');
const { phanLoaiKho } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { hopNhatUngVien4So } = require('../lib/tri-thuc/hop-nhat-ung-vien');
const { lamNongBoDiBac } = require('../lib/tri-thuc/bo-di-bac');
const { chuanMaBieu } = require('../lib/tri-thuc/bac-bieu');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

const boTd = (ma) => String(ma || '').replace(/:td\d+/g, '');

export const CHUONG_CO_LOP_DI_BANG = new Set(['39', '40', '73', '83', '84', '85', '90', '94', '95', '96']);

function taoOThongKeBac() {
  return {
    tong: 0,
    hetCauDeHoi: 0,
    cauThamChieuBiLoc: 0,
    khachTraLoiKhongRo: 0,
    chuaPhuTuDien: 0,
    hetLuotHoi: 0,
    chuaDuCanCu: 0,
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

/** Tạo adapter gọi LLM cục bộ/gateway cho vai MO_HINH:<tên> khi chạy tay. */
async function taoGoiMoHinhMacDinh(tenMoHinh) {
  const { callLLMJson } = require('../lib/llm-tier');
  return async (messages) => {
    const sys = messages.find((m) => m.role === 'system')?.content || '';
    const usr = messages.find((m) => m.role === 'user')?.content || '';
    const res = await callLLMJson(sys, usr, { model: tenMoHinh || undefined, maxTokens: 400 });
    return res?.json || res?.text || '';
  };
}

/**
 * Chạy trọn thước đo hội thoại trên danh sách ca đã nạp.
 */
export async function chayDoHoiThoai({
  bo = 'thu-sach-hai-phan',
  nguoi = NGUOI_GIA_LAP.IM_LANG,
  buoc = 4,
  gioiHan = 0,
  moDauDayDu = false,
  tatKiemBangChung = false,
  choNhomDung = false,
  giuMaCu = false,
  goiMoHinh = null,
  dieuPhoi = 'bo-di-bac',
} = {}) {
  lamNongBoDiBac();
  const { ds: dsGoc, tongBo } = napBoThu(bo, buoc, gioiHan);
  const dsLoaiMaCu = [];
  const ds = [];
  if (choNhomDung && !giuMaCu) {
    for (const ca of dsGoc) {
      if (ca.maDung && chu(`bieu:${ca.maDung}`) == null) dsLoaiMaCu.push(ca);
      else ds.push(ca);
    }
  } else {
    ds.push(...dsGoc);
  }

  let hamMoHinh = goiMoHinh;
  if ((nguoi === NGUOI_GIA_LAP.MO_HINH || nguoi.startsWith(`${NGUOI_GIA_LAP.MO_HINH}:`)) && !hamMoHinh) {
    const tenMoHinh = nguoi.includes(':') ? nguoi.split(':').slice(1).join(':') : '';
    hamMoHinh = await taoGoiMoHinhMacDinh(tenMoHinh);
  }
  // DOI_KHANG (khế ước S9): như TIEN_TRI, nhưng gặp câu bẫy (không lựa chọn nào giữ mã đúng) thì KHÔNG nói "không rõ" mà chọn
  // lựa chọn đầu tiên. Khách thật trả lời câu bẫy theo sự thật của hàng, tức cũng chọn một lựa chọn nào đó; người trả lời này
  // đo xem chỉ bằng câu trả lời, máy có bị dắt tới một mã chốt sai không. Số phải bằng 0 là chotSai.
  const traLoiDoiKhang = async (cauHoi, ca) => {
    const r = traLoiTienTri(cauHoi, { maDung: ca?.maDung });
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
  const pheuKhongTienLe = boKenh.length
    ? (arg) => hopNhatUngVien4So({ ...arg, boKenh })
    : undefined;

  const soLieu = {
    bo,
    nguoi,
    moDauDayDu,
    tatKiemBangChung,
    ...(choNhomDung ? {
      choNhomDung: true,
      ...(giuMaCu ? { giuMaCu: true } : {}),
      tongBoGoc: tongBo,
      soCaGocTruocLoc: dsGoc.length,
      soCaLoaiMa8DaDoi: dsLoaiMaCu.length,
    } : {}),
    tongBo,
    soCa: ds.length,
    chotSai: 0,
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
        }
      : {}),
  };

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
  };
  const danhSachMauDung = choNhomDung
    ? {
        hetCauDeHoi: [],
        cauThamChieuBiLoc: [],
        khachTraLoiKhongRo: [],
        chuaPhuTuDien: [],
        hetLuotHoi: [],
        chuaDuCanCu: [],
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

  const t0 = Date.now();
  for (const ca of ds) {
    const nhom4ChoSan = choNhomDung
      ? (ca.maDung ? String(ca.maDung).slice(0, 4) : (Array.isArray(ca.nhomDung) && ca.nhomDung[0] ? String(ca.nhomDung[0]).slice(0, 4) : null))
      : null;
    const maChuong = nhom4ChoSan ? nhom4ChoSan.slice(0, 2) : (ca.maDung ? String(ca.maDung).slice(0, 2) : '00');
    const oChuong = choNhomDung
      ? (CHUONG_CO_LOP_DI_BANG.has(maChuong) ? soLieu.theoNhomChuong.coLopDiBang10 : soLieu.theoNhomChuong.conLai87)
      : null;
    if (oChuong) oChuong.soCa += 1;

    let soCa = moSoCa({
      maLuot: ca.id,
      kenh: 'ERP',
      nguoiTraLoi: 'KHACH_GIA_LAP',
      loiKhach: moDauDayDu ? ca.ten : ca.loiMoDau,
    });

    const tranVong = (soCa.luotHoi.tranLuot || 4) + 2;
    let loiRaCuoi = null;
    let kqBoDiBacCuoi = null;
    let daKetThuc = false;
    let soCauCa = 0;
    const cauHoiTruocChoThua = [];

    for (let vong = 0; vong < tranVong; vong += 1) {
      const diBacOpts = { kemRuiRo: false, dungPheu7Kenh: true, ...(pheuKhongTienLe ? { hopNhatUngVien4So: pheuKhongTienLe } : {}) };
      const kqLuot = dieuPhoi === 'ghep-chuoi'
        ? await chayMotLuotGhepChuoi(soCa, { boKenh, diBacOpts })
        : await chayMotLuotHoiThoai(soCa, { ...(nhom4ChoSan ? { dauVaoBoSung: { nhom4DauVao: nhom4ChoSan } } : {}), diBacOpts });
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
      for (const c of cauHoi) {
        soCauCa += 1;
        soLieu.tongCauHoi += 1;
        if (c.loaiCau !== 'DU_KIEN') {
          soLieu.cauThamChieu += 1;
          ghiMau('cauThamChieu', { id: ca.id, khoa: c.khoa, noiDung: c.noiDung, ...(choNhomDung ? { maDung: ca.maDung } : {}) }, bacHienTai);
        }
        const daCoKhoa = soCa.duKien.some((d) => d.khoa === c.khoa && d.hopLe === true && d.giaTri !== 'KHONG_RO');
        if (daCoKhoa && c.xacNhanMauThuan !== true) {
          soLieu.cauHoiLai += 1;
          ghiMau('cauHoiLai', { id: ca.id, khoa: c.khoa, ten: ca.loiMoDau, ...(choNhomDung ? { maDung: ca.maDung } : {}) }, bacHienTai);
        }
      }

      const phanHoi = await traLoiFn(cauHoi, ca);
      for (const kb of phanHoi.cauBay || []) {
        soLieu.cauBay += 1;
        ghiMau('cauBay', { id: ca.id, khoa: kb, maDung: ca.maDung, ten: ca.loiMoDau }, bacHienTai);
      }

      if (nguoi === NGUOI_GIA_LAP.MO_HINH || nguoi.startsWith(`${NGUOI_GIA_LAP.MO_HINH}:`)) {
        const chuanTt = traLoiTienTri(cauHoi, { maDung: ca.maDung });
        for (const d of phanHoi.duKien || []) {
          const tt = (chuanTt.duKien || []).find((x) => x.khoa === d.khoa);
          if (tt && tt.giaTri !== d.giaTri) soLieu.traLoiLech += 1;
        }
      }

      let duKienGui = phanHoi.duKien || [];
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
          if (nguoi === NGUOI_GIA_LAP.TIEN_TRI && d.hopLe === true && d.giaTri !== 'KHONG_RO') {
            cauHoiTruocChoThua.push({ khoa: d.khoa, conSongTruoc: soCa.ungVien.conSong });
          }
        }
        soCa = soCaSau;
      }
    }

    if (soCauCa === 0) soLieu.phanBoCauHoi['0'] += 1;
    else if (soCauCa === 1) soLieu.phanBoCauHoi['1'] += 1;
    else if (soCauCa === 2) soLieu.phanBoCauHoi['2'] += 1;
    else if (soCauCa === 3) soLieu.phanBoCauHoi['3'] += 1;
    else soLieu.phanBoCauHoi['4+'] += 1;

    const bacDungCuoi = choNhomDung ? xacDinhBacDungTuVet(soCa) : null;

    if (!daKetThuc || !loiRaCuoi) {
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
      continue;
    }

    if (loiRaCuoi.loai === 'CHOT') {
      const dung = ca.maDung ? loiRaCuoi.maChot === ca.maDung : (ca.nhomDung || []).includes(String(loiRaCuoi.maChot).slice(0, 4));
      if (dung) {
        soLieu.chotDung += 1;
        if (oChuong) oChuong.chotDung += 1;
      } else {
        soLieu.chotSai += 1;
        if (oChuong) oChuong.chotSai += 1;
        ghiMau('chotSai', { id: ca.id, maDung: ca.maDung, maChot: loiRaCuoi.maChot, ten: ca.ten }, bacDungCuoi);
      }
    } else if (loiRaCuoi.loai === 'CO_DIEU_KIEN') {
      if (demNhomDungTrongBang(loiRaCuoi.dapAnDieuKien, ca)) {
        soLieu.coDieuKienChua += 1;
        if (oChuong) oChuong.coDieuKienChua += 1;
      } else {
        soLieu.coDieuKienLot += 1;
        if (oChuong) oChuong.coDieuKienLot += 1;
        ghiMau('coDieuKienLot', { id: ca.id, maDung: ca.maDung, maDau: (loiRaCuoi.dapAnDieuKien || []).slice(0, 5).map((n) => n.ma), ten: ca.loiMoDau }, bacDungCuoi);
      }
    } else if (loiRaCuoi.loai === 'CHUYEN_GIA') {
      soLieu.chuyenGia += 1;
      const ld = loiRaCuoi.lyDo || 'KHAC';
      soLieu.chuyenGiaTheoLyDo[ld] = (soLieu.chuyenGiaTheoLyDo[ld] || 0) + 1;
      if (oChuong) {
        oChuong.chuyenGia += 1;
        oChuong.chuyenGiaTheoLyDo[ld] = (oChuong.chuyenGiaTheoLyDo[ld] || 0) + 1;
      }
      ghiMau('chuyenGia', { id: ca.id, lyDo: ld, maDung: ca.maDung, ten: ca.loiMoDau }, bacDungCuoi);
    } else if (loiRaCuoi.loai === 'THU_LAI') {
      soLieu.thuLai += 1;
      if (oChuong) oChuong.thuLai += 1;
    }

    if (choNhomDung && loiRaCuoi.loai !== 'CHOT') {
      if (oChuong) oChuong[`dungBac${bacDungCuoi}`] += 1;
      const oBac = soLieu.dungTheoBac[String(bacDungCuoi)];
      const nguyenNhan = phanLoaiNguyenNhanDung(soCa, daKetThuc, loiRaCuoi, kqBoDiBacCuoi);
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
  }

  soLieu.dieuPhoi = dieuPhoi;
  soLieu.ms = Date.now() - t0;
  const dat = soLieu.chotSai === 0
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
    ? ` | choNhomDung=true | giuMaCu=${Boolean(soLieu.giuMaCu)} | loaiMa8DaDoi=${soLieu.soCaLoaiMa8DaDoi} | truocLoc=${soLieu.soCaGocTruocLoc}`
    : '';
  // Dòng đầu chỉ mang `dieuPhoi=` khi chọn bộ điều phối khác mặc định, để đầu ra của lệnh không tuỳ chọn trùng với bản trước.
  console.log(`${soLieu.dieuPhoi && soLieu.dieuPhoi !== 'bo-di-bac' ? `dieuPhoi=${soLieu.dieuPhoi} | ` : ''}bo=${soLieu.bo} | nguoi=${soLieu.nguoi} | moDauDayDu=${soLieu.moDauDayDu} | tatKiemBangChung=${soLieu.tatKiemBangChung}${tepChoNhomDung} | soCa=${soLieu.soCa}/${soLieu.tongBo} | ms=${soLieu.ms}`);
  console.log('--- Bon so bat buoc bang 0 ---');
  console.log(`chotSai=${soLieu.chotSai} | treo=${soLieu.treo} | cauThamChieu=${soLieu.cauThamChieu} | duKienKhongBangChung=${soLieu.duKienKhongBangChung}`);
  console.log('--- Ket qua ---');
  console.log(`chotDung=${soLieu.chotDung} | coDieuKienChua=${soLieu.coDieuKienChua} | coDieuKienLot=${soLieu.coDieuKienLot} | chuyenGia=${soLieu.chuyenGia} ${JSON.stringify(soLieu.chuyenGiaTheoLyDo)} | thuLai=${soLieu.thuLai}`);
  console.log(`bacDung4=${soLieu.bacDung4} | bacDung6=${soLieu.bacDung6} | bacDung8=${soLieu.bacDung8} | bacSai=${soLieu.bacSai}`);
  console.log('--- Cau hoi ---');
  console.log(`tongCauHoi=${soLieu.tongCauHoi} | phanBo=${JSON.stringify(soLieu.phanBoCauHoi)} | cauThua=${soLieu.cauThua} | cauHoiLai=${soLieu.cauHoiLai} | cauBay=${soLieu.cauBay} | cauKhongRo=${soLieu.cauKhongRo}`);
  if (soLieu.nguoi.startsWith('MO_HINH')) {
    console.log(`traLoiLech=${soLieu.traLoiLech} | bangChungBiBac=${soLieu.bangChungBiBac}`);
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
  console.log(dat ? 'PASS thuoc-do-hoi-thoai (bon so bat buoc bang 0)' : 'FAIL thuoc-do-hoi-thoai (co so bat buoc khac 0)');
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
  const choNhomDung = argv.includes('--cho-nhom-dung');
  const giuMaCu = argv.includes('--giu-ma-cu');
  return {
    bo,
    nguoi,
    buoc,
    gioiHan,
    moDauDayDu,
    tatKiemBangChung,
    ...(choNhomDung ? { choNhomDung: true } : {}),
    ...(giuMaCu ? { giuMaCu: true } : {}),
    dieuPhoi,
  };
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  const opts = phanTichThamSo(process.argv.slice(2));
  const kq = await chayDoHoiThoai(opts);
  inBaoCao(kq);
  process.exit(kq.dat ? 0 : 1);
}
