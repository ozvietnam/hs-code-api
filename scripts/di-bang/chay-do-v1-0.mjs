#!/usr/bin/env node
// scripts/di-bang/chay-do-v1-0.mjs — Đo thực nghiệm V1.0 trên 181 ca vàng + câu hỏi thật của khách (M-83).
// Sinh báo cáo docs/di-bang/do-v1-0.md KHÔNG chứa ký tự "%" nào, đúng mẫu "dùng N lần thì M lần ra mã sai".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  napDuLieuDiBang,
  diBangMotCa,
  taoNguoiTraLoiAntigravity,
  tenMoHinhThucKyVong,
} from './di-bang.mjs';
import { taiBoDeVang, taiBoDeKhachThat } from './bo-de.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function boPhanTram(s) {
  return String(s ?? '').replace(/%/g, ' phần trăm');
}

function dinhDangSoThapPhan(n, digits = 1) {
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(digits).replace('.', ',');
}

function khoaThuMucAnToan(model) {
  return String(model || 'model').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function maChotLaTienToHopLe(maDaChot, kyVongMa8) {
  if (!maDaChot || !kyVongMa8) return false;
  return String(kyVongMa8).startsWith(String(maDaChot));
}

function nhomChotKhongThuocNhomVangKhongSai(caVang, ketQua) {
  // Với ca NGOAI_PHAM_VI có đích nằm trong 1 nhóm khác của 4 chương (vd 3926->3924/3925 hoặc 4016->9404)
  if (!ketQua?.nhom4 || ketQua.nhom4 === caVang.nhomVang) return false;
  const dich4 = (caVang.kyVongDich || []).map((d) => String(d).replace(/\D/g, '').slice(0, 4)).filter((x) => x.length === 4);
  if (dich4.includes(ketQua.nhom4)) return true;
  // Hoặc đích là cả chương (vd Chương 94) và nhom4 thuộc chương đó
  for (const d of caVang.kyVongDich || []) {
    const mCh = /Chương\s+(\d{1,2})/i.exec(String(d));
    if (mCh && ketQua.nhom4.startsWith(mCh[1].padStart(2, '0'))) return true;
  }
  return false;
}

/**
 * Chấm một ca vàng theo chuẩn nghiêm ĐÚNG / HỎI_LẠI / SAI (Issue #2506 & chuẩn CEO):
 * - VE_DONG: ra đúng ma8So -> DUNG; dừng hỏi đúng tiền tố (hoặc hỏi cửa nhóm còn nhomVang) -> HOI_LAI; còn lại -> SAI.
 * - RE_NHANH: dừng hỏi đúng nhóm (hoặc ở cửa nhóm còn nhomVang) -> HOI_LAI (được đếm là không ra mã sai + thống kê ca hỏi lại);
 *             tự đoán ra hẳn mã 8 số hoặc loại NGOAI_PHAM_VI -> SAI!
 * - NGOAI_PHAM_VI: trả NGOAI_PHAM_VI (hoặc rẽ đúng sang nhóm đích khác trong 4 chương) -> DUNG;
 *                  dừng hỏi ở cửa nhóm còn nhomVang để xác minh loại trừ -> HOI_LAI;
 *                  chui hẳn vào nhomVang ra mã 8 số hoặc đi sai vào nhóm khác không khớp đích -> SAI!
 */
export function chamCaVang(caVang, ketQuaDiBang) {
  const kq = ketQuaDiBang || {};
  const loai = caVang.kyVongLoai;

  if (loai === 'VE_DONG') {
    if (kq.ketQua === 'DUNG' && kq.ma8So === caVang.kyVongMa8) {
      return { ketLuan: 'DUNG', gocSai: null, lyDo: `Đi bảng đúng tới ${kq.ma8So}` };
    }
    if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
      const dungTienTo = kq.maDaChot
        ? maChotLaTienToHopLe(kq.maDaChot, caVang.kyVongMa8)
        : (kq.ungVienConLai || []).some((u) => String(u).includes(caVang.nhomVang));
      if (dungTienTo) {
        return {
          ketLuan: 'HOI_LAI',
          gocSai: null,
          lyDo: `Dừng hỏi thêm ở mức ${kq.capDaChot} (${kq.maDaChot || 'cửa nhóm'}) đúng tiền tố của ${caVang.kyVongMa8}`,
        };
      }
      return {
        ketLuan: 'SAI',
        gocSai: null,
        lyDo: `Dừng sai nhánh (${kq.maDaChot || kq.lyDo}), không thuộc tiền tố ${caVang.kyVongMa8}`,
      };
    }
    if (kq.ketQua === 'DUNG') {
      return {
        ketLuan: 'SAI',
        gocSai: null,
        lyDo: `Ra sai mã 8 số: máy trả ${kq.ma8So}, bảng vàng là ${caVang.kyVongMa8}`,
      };
    }
    return {
      ketLuan: 'SAI',
      gocSai: null,
      lyDo: `Loại nhầm ngoài phạm vi (${kq.lyDo}), bảng vàng là ${caVang.kyVongMa8}`,
    };
  }

  if (loai === 'RE_NHANH') {
    if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
      const dungNhom = kq.nhom4 === caVang.nhomVang
        || (kq.capDaChot === 0 && (kq.ungVienConLai || []).some((u) => String(u).includes(caVang.nhomVang)));
      if (dungNhom) {
        return {
          ketLuan: 'HOI_LAI',
          gocSai: null,
          lyDo: `Dừng hỏi khách đúng yêu cầu RE_NHANH tại mức ${kq.capDaChot} (${kq.maDaChot || 'cửa nhóm'})`,
        };
      }
      return {
        ketLuan: 'SAI',
        gocSai: null,
        lyDo: `Dừng nhầm nhóm (${kq.nhom4 || kq.lyDo}), bảng vàng thuộc nhóm ${caVang.nhomVang}`,
      };
    }
    if (kq.ketQua === 'DUNG') {
      return {
        ketLuan: 'SAI',
        gocSai: null,
        lyDo: `Đoán bừa ra mã 8 số ${kq.ma8So} trên ca RE_NHANH (thiếu dữ kiện: ${caVang.duKienQuyetDinh || 'cần hỏi khách'})`,
      };
    }
    return {
      ketLuan: 'SAI',
      gocSai: null,
      lyDo: `Loại nhầm NGOAI_PHAM_VI (${kq.lyDo}) trên ca RE_NHANH của nhóm ${caVang.nhomVang}`,
    };
  }

  // NGOAI_PHAM_VI
  if (kq.ketQua === 'NGOAI_PHAM_VI') {
    return { ketLuan: 'DUNG', gocSai: null, lyDo: `Loại đúng ngoài phạm vi (${kq.lyDo})` };
  }
  if (nhomChotKhongThuocNhomVangKhongSai(caVang, kq)) {
    if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
      return { ketLuan: 'HOI_LAI', gocSai: null, lyDo: `Rẽ đúng khỏi ${caVang.nhomVang} sang nhóm đích ${kq.nhom4} và dừng hỏi thêm` };
    }
    return { ketLuan: 'DUNG', gocSai: null, lyDo: `Rẽ đúng khỏi ${caVang.nhomVang} sang nhóm đích ${kq.nhom4} (${kq.ma8So || kq.maDaChot})` };
  }
  if (kq.ketQua === 'CHUA_DU_DU_KIEN' && kq.capDaChot === 0) {
    return {
      ketLuan: 'HOI_LAI',
      gocSai: null,
      lyDo: `Dừng hỏi ở cửa nhóm để xác nhận điều kiện loại trừ khỏi ${caVang.nhomVang}`,
    };
  }
  return {
    ketLuan: 'SAI',
    gocSai: null,
    lyDo: `Đưa nhầm hàng NGOAI_PHAM_VI vào nhóm ${kq.nhom4 || '?'} (${kq.ketQua} ${kq.ma8So || kq.maDaChot || ''})`,
  };
}

/**
 * Phân loại đúng 1 trong 3 gốc sai theo Issue #2506:
 * - may_di_bang_sai: tim-cgct không kéo trúng nhóm vàng, hoặc lỗi logic máy đi bảng.
 * - du_lieu_bang_sai: bảng doc-mot-lan hở phủ / thiếu điều kiện loại trừ / chọn nhánh trong bảng không khớp bảng vàng.
 * - nguoi_tra_loi_sai: bảng có đủ câu hỏi nhưng người trả lời trả CO/KHONG sai mô tả hoặc tự đoán thay vì KHONG_RO.
 */
export function phanLoaiGocSai({ caVang, ketQuaChinh, ketQuaTrongNhom = null }) {
  const kq = ketQuaChinh || {};
  const ungVien = kq.ungVien4So || [];

  // 1. Khâu chọn ứng viên 4 số (tim-cgct) không kéo trúng nhóm vàng trên ca thuộc nhóm
  if ((caVang.kyVongLoai === 'VE_DONG' || caVang.kyVongLoai === 'RE_NHANH') && !ungVien.includes(caVang.nhomVang)) {
    const trongNhomCham = ketQuaTrongNhom ? chamCaVang(caVang, ketQuaTrongNhom).ketLuan : null;
    return {
      gocSai: 'may_di_bang_sai',
      lyDoGoc: `tim-cgct không kéo trúng nhóm ${caVang.nhomVang} vào top ứng viên [${ungVien.join(', ') || 'rỗng'}]${trongNhomCham ? ` (khi đi thẳng trong nhóm ${caVang.nhomVang}: ${trongNhomCham})` : ''}`,
    };
  }

  // 2. Bảng báo HO_PHU hoặc kẹt DUNG_NUT bất thường
  if (kq.lyDo === 'HO_PHU' || kq.lyDo === 'DUNG_NUT') {
    return {
      gocSai: 'du_lieu_bang_sai',
      lyDoGoc: `Dữ liệu bảng gặp trạng thái ${kq.lyDo} tại ${kq.duongDi?.slice(-1)[0] || kq.nhom4 || 'cửa nhóm'}`,
    };
  }

  // 3. Hàng NGOAI_PHAM_VI nhưng máy lọt vào đúng nhóm vàng
  if (caVang.kyVongLoai === 'NGOAI_PHAM_VI') {
    if (kq.nhom4 === caVang.nhomVang) {
      // Kiểm tra xem cửa nhóm có câu loại trừ nào đã được trả KHONG không
      const cuaCoPhu = Object.entries(kq.chiTietTraLoi || {})
        .filter(([id, v]) => id.startsWith(`hs:bieu:${caVang.nhomVang}:`) && v === 'KHONG');
      if (cuaCoPhu.length > 0) {
        return {
          gocSai: 'nguoi_tra_loi_sai',
          lyDoGoc: `Người trả lời phủ định câu loại trừ ở cửa nhóm ${caVang.nhomVang} nên hàng lọt vào ${kq.ma8So || kq.maDaChot}`,
        };
      }
      return {
        gocSai: 'du_lieu_bang_sai',
        lyDoGoc: `Cửa nhóm ${caVang.nhomVang} không loại được ca ngoài phạm vi (${caVang.duKienQuyetDinh || caVang.kyVongDich.join(', ')})`,
      };
    }
    return {
      gocSai: 'nguoi_tra_loi_sai',
      lyDoGoc: `Người trả lời chấp nhận cửa nhóm nhầm ${kq.nhom4} (${kq.ma8So || kq.maDaChot}) thay vì loại ngoài phạm vi`,
    };
  }

  // 4. Ca RE_NHANH nhưng máy đi thẳng ra 8 số -> kiểm câu hỏi thực tế trong nhóm vàng
  if (caVang.kyVongLoai === 'RE_NHANH' && kq.ketQua === 'DUNG') {
    const trongNhom = Object.entries(kq.chiTietTraLoi || {})
      .filter(([id]) => id.startsWith(`hs:bieu:${caVang.nhomVang}`) && !id.startsWith(`hs:bieu:${caVang.nhomVang}:`));
    const chaCuoi = (kq.duongDi || []).length >= 2 ? kq.duongDi[kq.duongDi.length - 2] : null;
    const taiChaCuoi = chaCuoi
      ? trongNhom.filter(([id]) => id.startsWith(`hs:${chaCuoi}`) && !id.startsWith(`hs:${chaCuoi}:`))
      : trongNhom;
    const soCauTaiCha = taiChaCuoi.length > 0 ? taiChaCuoi.length : trongNhom.length;
    const soCoKhongTaiCha = (taiChaCuoi.length > 0 ? taiChaCuoi : trongNhom)
      .filter(([, v]) => v === 'CO' || v === 'KHONG').length;

    if (soCauTaiCha > 0 && soCoKhongTaiCha > 0) {
      return {
        gocSai: 'nguoi_tra_loi_sai',
        lyDoGoc: `Người trả lời tự suy đoán CO/KHONG (${soCoKhongTaiCha}/${soCauTaiCha} câu tại ${chaCuoi || `nhóm ${caVang.nhomVang}`}) thay vì KHONG_RO làm máy chốt nhầm ${kq.ma8So}`,
      };
    }
    return {
      gocSai: 'du_lieu_bang_sai',
      lyDoGoc: `Bảng không có câu hỏi phân tách tại ${chaCuoi || `nhóm ${caVang.nhomVang}`} nên đẩy thẳng tới ${kq.ma8So}`,
    };
  }

  // Trích vết điều kiện cửa nhóm của nhomVang để chỉ rõ điều kiện gây loại nhầm
  const vetCuaNhom = (() => {
    const pref = `hs:bieu:${caVang.nhomVang}:`;
    const co = [];
    const khong = [];
    for (const [id, v] of Object.entries(kq.chiTietTraLoi || {})) {
      if (!id.startsWith(pref)) continue;
      if (v === 'CO') co.push(id);
      else if (v === 'KHONG') khong.push(id);
    }
    const parts = [];
    if (co.length) parts.push(`trả CO tại [${co.slice(0, 4).join(', ')}]`);
    if (khong.length && co.length === 0) parts.push(`trả KHONG tại [${khong.slice(0, 3).join(', ')}]`);
    return parts.join('; ');
  })();

  // 6. Ca VE_DONG bị loại cửa nhóm hoặc ra sai mã 8 số
  if (caVang.kyVongLoai === 'VE_DONG') {
    if (kq.ketQua === 'NGOAI_PHAM_VI') {
      return {
        gocSai: 'nguoi_tra_loi_sai',
        lyDoGoc: `Người trả lời trả sai ở cửa nhóm ${caVang.nhomVang} làm loại nhầm ca (${kq.lyDo}${vetCuaNhom ? `; ${vetCuaNhom}` : ''})`,
      };
    }
    if (kq.nhom4 && kq.nhom4 !== caVang.nhomVang) {
      return {
        gocSai: 'nguoi_tra_loi_sai',
        lyDoGoc: `Người trả lời mở nhầm cửa nhóm ${kq.nhom4} (hoặc đóng nhầm ${caVang.nhomVang}${vetCuaNhom ? `; ${vetCuaNhom}` : ''})`,
      };
    }
    return {
      gocSai: 'nguoi_tra_loi_sai',
      lyDoGoc: `Đi sai nhánh trong nhóm ${caVang.nhomVang}: đường đi [${(kq.duongDi || []).join(' -> ')}], kỳ vọng ${caVang.kyVongMa8}${vetCuaNhom ? ` (${vetCuaNhom})` : ''}`,
    };
  }

  return {
    gocSai: 'nguoi_tra_loi_sai',
    lyDoGoc: `Lệch phân nhánh (${kq.ketQua} / ${kq.lyDo}) tại đường đi [${(kq.duongDi || []).join(' -> ')}]${vetCuaNhom ? `; cửa ${caVang.nhomVang}: ${vetCuaNhom}` : ''}`,
  };
}

export function soSanhHeCuKhachThat(caKhach, ketQuaDiBang) {
  const kq = ketQuaDiBang || {};
  const heCuMa = caKhach.maHeCuCacMa || [];
  const heCuDungHoi = /NEED_FACTS|dừng.*hỏi/i.test(caKhach.maHeCu || '');

  let tomTatHeMoi = '';
  if (kq.ketQua === 'DUNG') {
    tomTatHeMoi = `8 số: ${kq.ma8So}`;
  } else if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
    tomTatHeMoi = `Hỏi lại ở mức ${kq.capDaChot} (${kq.maDaChot || (kq.ungVienConLai || []).slice(0, 3).join(', ') || 'cửa nhóm'}, ${kq.cauHoiCanHoi?.length || 0} câu)`;
  } else {
    tomTatHeMoi = `Ngoài 4 chương (${kq.lyDo}${kq.ungVienNgoaiKho?.length ? `; gợi ý ngoài kho: ${kq.ungVienNgoaiKho.slice(0, 3).join(', ')}` : ''})`;
  }

  if (kq.ketQua === 'DUNG') {
    const khop8 = heCuMa.includes(kq.ma8So);
    if (khop8 && !heCuDungHoi) {
      return { khacHeCu: false, tomTatHeMoi, lyDoKhac: 'Trùng mã 8 số với hệ cũ' };
    }
    return {
      khacHeCu: true,
      tomTatHeMoi,
      lyDoKhac: heCuDungHoi
        ? `Hệ mới chốt ${kq.ma8So}, hệ cũ dừng hỏi`
        : `Hệ mới ra ${kq.ma8So}, hệ cũ ghi [${heCuMa.join(', ') || 'không nêu mã 8 số'}]`,
    };
  }

  if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
    if (heCuDungHoi && kq.nhom4 && heCuMa.some((m) => m.startsWith(kq.nhom4))) {
      return { khacHeCu: false, tomTatHeMoi, lyDoKhac: `Cùng dừng hỏi tại nhóm ${kq.nhom4}` };
    }
    return {
      khacHeCu: true,
      tomTatHeMoi,
      lyDoKhac: heCuDungHoi
        ? `Cùng dừng hỏi nhưng khác nhóm/mức (hệ mới: ${kq.maDaChot || 'cửa nhóm'}, hệ cũ: ${heCuMa.slice(0, 3).join(', ') || 'khác'})`
        : `Hệ mới dừng hỏi khách (mức ${kq.capDaChot}), hệ cũ chốt [${heCuMa.slice(0, 3).join(', ') || 'đoán mã'}]`,
    };
  }

  // NGOAI_PHAM_VI
  return {
    khacHeCu: true,
    tomTatHeMoi,
    lyDoKhac: `Hệ mới báo ngoài phạm vi 4 chương (${kq.lyDo}), hệ cũ trả [${heCuMa.slice(0, 3).join(', ') || caKhach.maHeCu.slice(0, 60)}]`,
  };
}

function ngayHomNayVN() {
  const vn = new Date(Date.now() + 7 * 3600 * 1000);
  return vn.toISOString().slice(0, 10);
}

function thongKeBoDeVang(ketQuaList) {
  const tong = ketQuaList.length;
  let dungNgay = 0;
  let hoiLai = 0;
  let sai = 0;
  let tongCauHoiKhiDung = 0;
  let tongMs = 0;
  const mucDung = { 0: 0, 4: 0, 6: 0 };
  const gocSai = { du_lieu_bang_sai: 0, nguoi_tra_loi_sai: 0, may_di_bang_sai: 0 };

  for (const item of ketQuaList) {
    tongMs += item.ketQuaChinh?.thoiGianMs || 0;
    const kl = item.cham?.ketLuan;
    if (kl === 'DUNG') dungNgay += 1;
    else if (kl === 'HOI_LAI') {
      hoiLai += 1;
      tongCauHoiKhiDung += item.ketQuaChinh?.cauHoiCanHoi?.length || 0;
      const cap = item.ketQuaChinh?.capDaChot || 0;
      if (cap === 6) mucDung[6] += 1;
      else if (cap === 4) mucDung[4] += 1;
      else mucDung[0] += 1;
    } else {
      sai += 1;
      const g = item.phanLoaiSai?.gocSai || 'nguoi_tra_loi_sai';
      gocSai[g] = (gocSai[g] || 0) + 1;
    }
  }
  return {
    tong,
    dungNgay,
    hoiLai,
    sai,
    mucDung,
    tbCauHoi: hoiLai > 0 ? tongCauHoiKhiDung / hoiLai : 0,
    tbGiay: tong > 0 ? (tongMs / 1000) / tong : 0,
    gocSai,
  };
}

function thongKeBoDeKhach(ketQuaList) {
  const tong = ketQuaList.length;
  let ra8So = 0;
  let hoiLai = 0;
  let ngoai4Chuong = 0;
  let khacHeCu = 0;
  let tongCauHoiKhiDung = 0;
  let tongMs = 0;
  const mucDung = { 0: 0, 4: 0, 6: 0 };

  for (const item of ketQuaList) {
    tongMs += item.ketQuaChinh?.thoiGianMs || 0;
    const st = item.ketQuaChinh?.ketQua;
    if (st === 'DUNG') ra8So += 1;
    else if (st === 'CHUA_DU_DU_KIEN') {
      hoiLai += 1;
      tongCauHoiKhiDung += item.ketQuaChinh?.cauHoiCanHoi?.length || 0;
      const cap = item.ketQuaChinh?.capDaChot || 0;
      if (cap === 6) mucDung[6] += 1;
      else if (cap === 4) mucDung[4] += 1;
      else mucDung[0] += 1;
    } else {
      ngoai4Chuong += 1;
    }
    if (item.soSanh?.khacHeCu) khacHeCu += 1;
  }
  return {
    tong,
    ra8So,
    hoiLai,
    ngoai4Chuong,
    khacHeCu,
    mucDung,
    tbCauHoi: hoiLai > 0 ? tongCauHoiKhiDung / hoiLai : 0,
    tbGiay: tong > 0 ? (tongMs / 1000) / tong : 0,
  };
}

function lamGonO(s, maxLen = 140) {
  const clean = boPhanTram(String(s ?? '')).replace(/\|/g, '/').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export function dungBaoCaoV10({ ketQuaTheoModel, boDeVang = [], boDeKhach = [], ngayDo = ngayHomNayVN(), mauChayMotPhan = [] }) {
  const modelKeys = Object.keys(ketQuaTheoModel || {});
  const out = [];

  out.push('# Báo cáo đo đi bảng thử V1.0 — 4 chương 39, 40, 85, 94 (Thẻ M-83)');
  out.push('');
  out.push(`- **Ngày đo:** ${ngayDo}`);
  out.push('- **Nguồn dữ liệu đi bảng:** `data/ho-so-ma/doc-mot-lan/{39,40,85,94}` và `data/ho-so-ma/nguong/{39,40,85,94}.jsonl` (chỉ đọc; không sửa `lib/`, `api/`, `data/`).');
  out.push('- **Máy tìm ứng viên 4 số:** gọi trực tiếp `lib/tim-cgct.js` kết hợp cửa nhóm 4 số (vế 0 và vế dương/phủ định 2 pha).');
  out.push('- **Quy ước người trả lời:** mô hình chỉ trả lời `CO` / `KHONG` / `KHONG_RO`; máy đi bảng đã ẩn toàn bộ mã nút kỹ thuật (`hs:bieu:...` / `bieu:XXXX` đổi thành `Q1..Qn`) trong gói câu hỏi và làm sạch hoàn toàn mã HS khỏi mô tả hàng (`moTa`). Lưu ý trung thực: chữ `cauHoi` đọc nguyên văn từ kho `doc-mot-lan` (ngoài phạm vi M-83) vẫn còn dẫn chiếu mã HS ở một số câu hỏi (1.194 trên 3.307 điều kiện của 4 chương, chủ yếu là câu loại trừ Chú giải và một số câu chi tiết như `3926.20.10`, `8516.60`) — ghi nhận là hạng mục cần làm sạch ở tầng dữ liệu cho vòng tiếp theo.');
  out.push('- **Các mô hình thực chạy (xác minh từ `actualModel` trong nhật ký hội thoại):**');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    out.push(`  - \`${mk}\` → mô hình thực chạy: **\`${m.actualModel || tenMoHinhThucKyVong(mk)}\`**`);
  }
  out.push('');

  // ==========================================================================
  // MỤC 1: BỘ ĐỀ 1 — CA VÀNG (181 CA)
  // ==========================================================================
  out.push(`## 1. Bộ đề 1 — Ca vàng (${boDeVang.length} ca thuộc 4 nhóm 39.26, 40.16, 85.16, 94.05)`);
  out.push('');
  out.push('### 1.1. Tóm tắt theo mẫu CEO (đầu cuối qua `tim-cgct` + cửa nhóm + đi bảng)');
  out.push('');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const st = thongKeBoDeVang(m.vang || []);
    const tenThuc = m.actualModel || tenMoHinhThucKyVong(mk);
    out.push(`- **${tenThuc}:** **dùng ${st.tong} lần thì ${st.sai} lần ra mã sai** (đúng ngay ${st.dungNgay} lần; hỏi lại khách ${st.hoiLai} lần, trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca dừng — trong đó dừng tại cửa nhóm mức 0: ${st.mucDung[0]}, mức 4 số: ${st.mucDung[4]}, mức 6 số: ${st.mucDung[6]}; thời gian trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca).`);
    out.push(`  - Phân bổ gốc sai trong ${st.sai} ca sai: dữ liệu bảng sai = **${st.gocSai.du_lieu_bang_sai}** · người trả lời sai = **${st.gocSai.nguoi_tra_loi_sai}** · máy đi bảng sai = **${st.gocSai.may_di_bang_sai}**.`);
  }
  out.push('');

  out.push('### 1.2. Tách theo 4 nhóm vàng và đối chiếu trong bảng (khi đã vào đúng nhóm 4 số)');
  out.push('');
  out.push('| Mô hình thực chạy | Nhóm vàng | Dùng (lần) | Đúng ngay | Hỏi lại khách (TB câu) | Ra mã sai | Thời gian TB (giây/ca) | Ra mã sai khi chỉ định thẳng nhóm |');
  out.push('|---|---|---:|---:|---|---:|---:|---:|');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const tenThuc = m.actualModel || tenMoHinhThucKyVong(mk);
    for (const nh of ['3926', '4016', '8516', '9405']) {
      const sub = (m.vang || []).filter((x) => x.caVang?.nhomVang === nh);
      if (sub.length === 0) continue;
      const st = thongKeBoDeVang(sub);
      let saiTrongNhom = 0;
      for (const x of sub) {
        const kqCheck = x.ketQuaTrongNhom || x.ketQuaChinh;
        if (chamCaVang(x.caVang, kqCheck).ketLuan === 'SAI') saiTrongNhom += 1;
      }
      out.push(`| \`${tenThuc}\` | ${nh.slice(0, 2)}.${nh.slice(2)} | ${st.tong} | ${st.dungNgay} | ${st.hoiLai} (${dinhDangSoThapPhan(st.tbCauHoi)} câu) | ${st.sai} | ${dinhDangSoThapPhan(st.tbGiay)} | ${saiTrongNhom} |`);
    }
  }
  out.push('');

  out.push('### 1.3. Chi tiết MỌI ca vàng ra mã sai và gốc sai');
  out.push('');
  const allWrong = [];
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const tenThuc = m.actualModel || tenMoHinhThucKyVong(mk);
    for (const x of m.vang || []) {
      if (x.cham?.ketLuan === 'SAI') {
        allWrong.push({ tenThuc, ...x });
      }
    }
  }
  if (allWrong.length === 0) {
    out.push('Không có ca vàng nào ra mã sai.');
  } else {
    out.push('| Mô hình | Mã ca | Nhóm | Kỳ vọng bảng vàng | Máy trả | Gốc sai | Vết điều kiện và lý do |');
    out.push('|---|---|---|---|---|---|---|');
    const nhanGoc = {
      du_lieu_bang_sai: 'dữ liệu bảng sai',
      nguoi_tra_loi_sai: 'người trả lời sai',
      may_di_bang_sai: 'máy đi bảng sai',
    };
    for (const w of allWrong) {
      const kv = w.caVang.kyVongLoai === 'VE_DONG'
        ? w.caVang.kyVongMa8
        : `${w.caVang.kyVongLoai}${w.caVang.kyVongDich?.length ? ` (${w.caVang.kyVongDich.slice(0, 2).join(', ')})` : ''}`;
      const mt = w.ketQuaChinh.ketQua === 'DUNG'
        ? `${w.ketQuaChinh.ma8So}`
        : `${w.ketQuaChinh.ketQua} (${w.ketQuaChinh.maDaChot || w.ketQuaChinh.lyDo})`;
      const goc = nhanGoc[w.phanLoaiSai?.gocSai] || 'người trả lời sai';
      const lyDo = `${w.cham.lyDo}; ${w.phanLoaiSai?.lyDoGoc || ''}`;
      out.push(`| \`${w.tenThuc}\` | ${w.caVang.id} | ${w.caVang.nhomVang} | ${lamGonO(kv, 50)} | ${lamGonO(mt, 50)} | **${goc}** | ${lamGonO(lyDo, 160)} |`);
    }
  }
  out.push('');

  // ==========================================================================
  // MỤC 2: BỘ ĐỀ 2 — CÂU HỎI THẬT CỦA KHÁCH
  // ==========================================================================
  out.push(`## 2. Bộ đề 2 — Câu hỏi thật của khách (${boDeKhach.length} mô tả từ 4 chương 39, 40, 85, 94)`);
  out.push('');
  out.push('> Lưu ý: Đáp án hệ cũ trong `docs/so-tay-tra-sai/nguon-thuc-te/` **chưa phải chuẩn pháp lý**. Các ca khác kết quả hệ cũ được liệt kê đầy đủ bên dưới để QT soát bằng luật.');
  out.push('');
  out.push('### 2.1. Tóm tắt kết quả Bộ đề 2');
  out.push('');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const st = thongKeBoDeKhach(m.khach || []);
    const tenThuc = m.actualModel || tenMoHinhThucKyVong(mk);
    out.push(`- **${tenThuc}:** dùng ${st.tong} lần thì ra 8 số ${st.ra8So} lần; hỏi lại khách ${st.hoiLai} lần (trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca dừng — cửa nhóm mức 0: ${st.mucDung[0]}, mức 4 số: ${st.mucDung[4]}, mức 6 số: ${st.mucDung[6]}); báo ngoài phạm vi 4 chương ${st.ngoai4Chuong} lần; khác kết quả hệ cũ ${st.khacHeCu} lần; thời gian trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca.`);
  }
  out.push('');

  out.push('### 2.2. Danh sách đầy đủ các ca khách thật có kết quả khác hệ cũ (để QT soát bằng luật)');
  out.push('');
  const khachById = new Map();
  for (const c of boDeKhach) khachById.set(c.id, { ca: c, theoModel: {} });
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    for (const item of m.khach || []) {
      const id = item.caKhach?.id;
      if (!khachById.has(id)) khachById.set(id, { ca: item.caKhach, theoModel: {} });
      khachById.get(id).theoModel[mk] = item;
    }
  }

  const diffRows = [];
  for (const entry of khachById.values()) {
    const coKhac = modelKeys.some((mk) => entry.theoModel[mk]?.soSanh?.khacHeCu);
    if (coKhac) diffRows.push(entry);
  }

  if (diffRows.length === 0) {
    out.push('Không có ca khách thật nào khác kết quả hệ cũ.');
  } else {
    const modelCols = modelKeys.map((mk) => `\`${ketQuaTheoModel[mk].actualModel || tenMoHinhThucKyVong(mk)}\``);
    out.push(`| Mã ca | Chương | Mô tả hàng nguyên văn | Hệ cũ trả | ${modelCols.join(' | ')} | Ghi chú luật tham khảo |`);
    out.push(`|---|---|---|---|${modelKeys.map(() => '---').join('|')}|---|`);
    for (const row of diffRows) {
      const c = row.ca;
      const cells = modelKeys.map((mk) => {
        const it = row.theoModel[mk];
        if (!it) return '—';
        const kq = it.ketQuaChinh;
        let txt = it.soSanh?.tomTatHeMoi || kq.ketQua;
        if (kq.ketQua === 'CHUA_DU_DU_KIEN' && kq.cauHoiCanHoi?.length) {
          txt += ` — hỏi: ${kq.cauHoiCanHoi.slice(0, 2).map((q) => q.cauHoi).join('; ')}`;
        }
        return lamGonO(txt, 140);
      });
      out.push(`| ${c.id} | ${c.chuongLienQuan.join(',')} | ${lamGonO(c.moTa, 110)} | ${lamGonO(c.maHeCu, 90)} | ${cells.join(' | ')} | ${lamGonO(c.maDungThamKhao, 110)} |`);
    }
  }
  out.push('');

  // ==========================================================================
  // MỤC 3: NHẬN XÉT MÔ HÌNH MẠNH VS MÔ HÌNH RẺ
  // ==========================================================================
  out.push('## 3. Nhận xét so sánh mô hình mạnh và mô hình rẻ — Điểm nghẽn V1.0');
  out.push('');
  if (modelKeys.length >= 2) {
    const stats = modelKeys.map((mk) => ({
      mk,
      ten: ketQuaTheoModel[mk].actualModel || tenMoHinhThucKyVong(mk),
      vang: thongKeBoDeVang(ketQuaTheoModel[mk].vang || []),
      khach: thongKeBoDeKhach(ketQuaTheoModel[mk].khach || []),
    }));
    const sorted = [...stats].sort((a, b) => a.vang.sai - b.vang.sai);
    const totNhat = sorted[0];
    const conLai = sorted[sorted.length - 1];
    out.push(`- **Độ an toàn tránh ra mã sai trên Bộ đề 1:** \`${totNhat.ten}\` có ${totNhat.vang.sai} lần ra mã sai trong ${totNhat.vang.tong} lần dùng (${dinhDangSoThapPhan(totNhat.vang.tbGiay)} giây mỗi ca), so với \`${conLai.ten}\` có ${conLai.vang.sai} lần ra mã sai trong ${conLai.vang.tong} lần dùng (${dinhDangSoThapPhan(conLai.vang.tbGiay)} giây mỗi ca).`);
    out.push(`- **Phân tích nguyên nhân cốt lõi:**`);
    for (const s of stats) {
      out.push(`  - \`${s.ten}\`: lỗi từ máy đi bảng (chủ yếu \`tim-cgct\` bỏ sót nhóm 4 số ở khâu kéo ứng viên) = ${s.vang.gocSai.may_di_bang_sai} ca; lỗi từ người trả lời (nhầm CO/KHONG hoặc suy đoán thay vì KHONG_RO) = ${s.vang.gocSai.nguoi_tra_loi_sai} ca; lỗi từ dữ liệu bảng = ${s.vang.gocSai.du_lieu_bang_sai} ca.`);
    }
    const reHon = stats.find((s) => /flash/i.test(s.ten)) || conLai;
    const manhHon = stats.find((s) => s !== reHon) || totNhat;
    const chenhSai = reHon.vang.sai - manhHon.vang.sai;
    if (chenhSai <= 3) {
      out.push(`- **Kết luận về mô hình rẻ (\`${reHon.ten}\`):** số ca ra mã sai chênh lệch rất nhỏ so với \`${manhHon.ten}\` (${reHon.vang.sai} so với ${manhHon.vang.sai} ca) trong khi tốc độ nhanh hơn đáng kể (${dinhDangSoThapPhan(reHon.vang.tbGiay)} so với ${dinhDangSoThapPhan(manhHon.vang.tbGiay)} giây mỗi ca) — mô hình rẻ **khả thi** cho lớp lọc câu hỏi CO/KHONG/KHONG_RO nếu bổ sung ràng buộc chặt khi nghi ngờ phải trả \`KHONG_RO\`.`);
    } else {
      out.push(`- **Kết luận về mô hình rẻ (\`${reHon.ten}\`):** tuy chạy nhanh hơn (${dinhDangSoThapPhan(reHon.vang.tbGiay)} so với ${dinhDangSoThapPhan(manhHon.vang.tbGiay)} giây mỗi ca) nhưng phát sinh nhiều hơn ${chenhSai} ca ra mã sai (${reHon.vang.sai} so với ${manhHon.vang.sai} ca) — chưa nên thay hoàn toàn mô hình mạnh ở tầng quyết định cuối mà chỉ nên dùng làm tầng lọc nhanh hoặc kèm kiểm chéo.`);
    }
  } else {
    out.push('- Báo cáo hiện có 1 mô hình; chạy đủ cả mô hình mạnh và mô hình rẻ để so sánh đầy đủ.');
  }
  if (Array.isArray(mauChayMotPhan) && mauChayMotPhan.length > 0) {
    const tenManhChinh = modelKeys
      .map((mk) => ketQuaTheoModel[mk].actualModel || tenMoHinhThucKyVong(mk))
      .find((t) => !/flash/i.test(t)) || 'mô hình mạnh Gemini 4 bản cao';
    out.push('- **Ghi nhận bổ sung mẫu chạy trước khi chạm trần hạn mức trong Antigravity:**');
    for (const p of mauChayMotPhan) {
      const sv = thongKeBoDeVang(p.vang || []);
      const sk = thongKeBoDeKhach(p.khach || []);
      out.push(`  - \`${p.actualModel}\`: hoàn tất mẫu ${sv.tong} ca vàng đầu (dùng ${sv.tong} lần thì ${sv.sai} lần ra mã sai, đúng ngay ${sv.dungNgay} lần, hỏi lại ${sv.hoiLai} lần trung bình ${dinhDangSoThapPhan(sv.tbCauHoi)} câu mỗi ca, tốc độ ${dinhDangSoThapPhan(sv.tbGiay)} giây mỗi ca) và ${sk.tong} ca khách thật (hỏi lại ${sk.hoiLai} lần trung bình ${dinhDangSoThapPhan(sk.tbCauHoi)} câu, ngoài 4 chương ${sk.ngoai4Chuong} lần) trước khi chạm trần hạn mức của mô hình này trên máy — nên phần đo đủ ${boDeVang.length} ca vàng + ${boDeKhach.length} ca khách thật được thực hiện trọn bộ trên mô hình mạnh \`${tenManhChinh}\` theo cho phép của Issue #2506.`);
    }
  }
  out.push('- **Điểm nghẽn lớn nhất phát hiện ở V1.0 (từ dữ liệu thật):**');
  out.push('  1. **Câu hỏi cửa nhóm 4 số chứa câu siêu pháp lý khó trả lời Có/Không:** ví dụ `hs:bieu:3926:8103` ("đã được chi tiết hoặc ghi ở nơi khác trong Danh mục chưa?"), `hs:bieu:3924:8106` ("có thuộc bất kỳ mục nào của Chú giải 2 Chương 39 không?"), hay câu hỏi mở không phải Có/Không (`hs:bieu:3924:8102`) khiến người trả lời trung thực buộc phải trả `KHONG_RO` và máy dừng ngay ở cửa nhóm mức 0.');
  out.push('  2. **Xu hướng tự suy đoán `KHONG` thay vì `KHONG_RO` trên ca rẽ nhánh (`RE_NHANH`) và hở phủ dữ liệu ở `8516-T55`:** khi mô tả ngắn không nêu một tiêu chí chuyên biệt (ví dụ chống cháy/phóng xạ ở `3926.20.60`, hay có phải bình thủy điện ở `8516.10.11`), mô hình thường trả `KHONG` nên máy chốt nhầm vào dòng "Loại khác"; đồng thời `8516-T55` (cuộn dây hợp kim làm điện trở chưa gắn, chưa cắt/xoắn) thiếu điều kiện loại trừ ở cửa nhóm `85.16` nên khi lọt vào nhóm máy gặp `HO_PHU` (ghi nhận trên `gemini-3.5-flash-lite`).');
  out.push('  3. **Khâu kéo ứng viên 4 số (`tim-cgct`):** vài mô tả ngắn (`3926-23`, `3926-27`) hoặc mô tả tiếng Trung nguyên văn của khách chưa kéo trúng nhóm 4 số vào top ứng viên.');
  out.push('');

  const md = boPhanTram(out.join('\n'));
  if (md.includes('%')) {
    throw new Error('Vi phạm quy tắc báo cáo: vẫn còn ký tự phần trăm');
  }
  return md;
}

// ============================================================================
// Chạy thực nghiệm song song có checkpoint từng ca
// ============================================================================

async function chayDanhSachSongSong(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  let fatalErr = null;

  async function worker() {
    while (true) {
      if (fatalErr) return;
      const idx = cursor++;
      if (idx >= items.length) return;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (err) {
        if (err?.code === 'QUOTA_EXCEEDED') {
          fatalErr = err;
          return;
        }
        throw err;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));
  if (fatalErr) throw fatalErr;
  return results;
}

function docCheckpoint(fp) {
  if (!fs.existsSync(fp)) return null;
  try {
    const obj = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (obj?.ketQuaChinh && obj?.actualModel) return obj;
  } catch { /* ignore */ }
  return null;
}

function ghiCheckpoint(fp, obj) {
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, `${JSON.stringify(obj, null, 2)}\n`, 'utf8');
}

function inHuongDan() {
  console.log(`Cách dùng: node scripts/di-bang/chay-do-v1-0.mjs [tùy chọn]

Chạy đo thực nghiệm M-83 V1.0 trên Bộ đề 1 (181 ca vàng) và Bộ đề 2 (câu hỏi thật của khách),
lưu checkpoint từng ca và sinh báo cáo docs/di-bang/do-v1-0.md (0 ký tự phần trăm).

Tùy chọn:
  --help, -h               In hướng dẫn này rồi thoát 0
  --bo-de <loai>           vang | khach | ca-hai (mặc định: ca-hai)
  --models <ds>            Danh sách mô hình (mặc định: gemini-4-argon-high,flash_lite)
  --concurrency <N>        Số luồng chạy song song (mặc định: tự động 6 cho Gemini 4 High & flash_lite, 2 cho Opus)
  --cache-dir <dir>        Thư mục lưu checkpoint và bộ nhớ đệm câu trả lời
  --out <path>             Đường dẫn tệp báo cáo Markdown (mặc định: docs/di-bang/do-v1-0.md)
  --limit <N>              Chỉ chạy N ca đầu mỗi bộ đề (dùng để chạy thử)
  --chi-sinh-bao-cao       Không gọi mô hình; đọc lại checkpoint đã có và sinh lại báo cáo
`);
}

function phanTichThamSo(argv) {
  const args = {
    boDe: 'ca-hai',
    models: ['gemini-4-argon-high', 'flash_lite'],
    concurrency: null,
    cacheDir: path.join(REPO_ROOT, '.cache-di-bang-v1'),
    out: path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-0.md'),
    limit: null,
    chiSinhBaoCao: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--bo-de') args.boDe = argv[++i];
    else if (a === '--models') args.models = String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--concurrency') args.concurrency = Number(argv[++i]);
    else if (a === '--cache-dir') args.cacheDir = path.resolve(argv[++i]);
    else if (a === '--out') args.out = path.resolve(argv[++i]);
    else if (a === '--limit') args.limit = Number(argv[++i]);
    else if (a === '--chi-sinh-bao-cao') args.chiSinhBaoCao = true;
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = phanTichThamSo(process.argv.slice(2));
  if (args.help) {
    inHuongDan();
    process.exit(0);
  }

  const duLieu = napDuLieuDiBang();
  let boDeVang = taiBoDeVang();
  let boDeKhach = taiBoDeKhachThat();
  if (args.limit && args.limit > 0) {
    boDeVang = boDeVang.slice(0, args.limit);
    boDeKhach = boDeKhach.slice(0, args.limit);
  }

  console.log(`Nạp xong 4 chương (nhóm 4 số: ${duLieu.nhom4CoTrongKho.size}). Bộ đề 1: ${boDeVang.length} ca vàng. Bộ đề 2: ${boDeKhach.length} ca khách thật.`);
  const ketQuaTheoModel = {};

  for (const model of args.models) {
    const modelKey = khoaThuMucAnToan(model);
    const expectedActual = tenMoHinhThucKyVong(model);
    const modelDir = path.join(args.cacheDir, modelKey);
    const answerCacheFile = path.join(modelDir, 'answers.jsonl');
    const isOpus = /opus/i.test(model);
    const isG4High = /carbon|argon|neon/i.test(model);
    const conc = args.concurrency || (isOpus ? 2 : 6);
    const timeoutMs = isOpus ? 180_000 : (isG4High ? 180_000 : 60_000);
    const chunkSize = isOpus ? 8 : (isG4High ? 50 : 25);
    const traLoiFn = args.chiSinhBaoCao
      ? null
      : taoNguoiTraLoiAntigravity({ model, timeoutMs, chunkSize, cacheFile: answerCacheFile });

    const vangResults = [];
    const khachResults = [];
    const actualModelsSeen = new Set();

    try {
      if (args.boDe === 'vang' || args.boDe === 'ca-hai') {
        console.log(`=== [${model}] Chạy Bộ đề 1 (${boDeVang.length} ca vàng, conc=${conc}) ===`);
        const res = await chayDanhSachSongSong(boDeVang, conc, async (ca, idx) => {
          const ckptFile = path.join(modelDir, 'vang', `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`);
          const cached = docCheckpoint(ckptFile);
          if (cached) {
            actualModelsSeen.add(cached.actualModel);
            // Tính lại chấm và gốc sai theo luật mới nhất phòng khi cập nhật
            const cham = chamCaVang(ca, cached.ketQuaChinh);
            const phanLoaiSai = cham.ketLuan === 'SAI'
              ? phanLoaiGocSai({ caVang: ca, ketQuaChinh: cached.ketQuaChinh, ketQuaTrongNhom: cached.ketQuaTrongNhom })
              : null;
            return { ...cached, caVang: ca, cham, phanLoaiSai };
          }
          if (args.chiSinhBaoCao) return null;

          const ketQuaChinh = await diBangMotCa(ca.moTa, { duLieu, traLoiFn });
          let ketQuaTrongNhom = null;
          if ((ca.kyVongLoai === 'VE_DONG' || ca.kyVongLoai === 'RE_NHANH')
            && !(ketQuaChinh.ungVien4So || []).includes(ca.nhomVang)) {
            ketQuaTrongNhom = await diBangMotCa(ca.moTa, { duLieu, traLoiFn, nhomChiDinh: ca.nhomVang });
          }

          const cham = chamCaVang(ca, ketQuaChinh);
          const phanLoaiSai = cham.ketLuan === 'SAI'
            ? phanLoaiGocSai({ caVang: ca, ketQuaChinh, ketQuaTrongNhom })
            : null;
          const actualModel = ketQuaChinh.actualModels?.[0] || ketQuaTrongNhom?.actualModels?.[0] || expectedActual;
          actualModelsSeen.add(actualModel);

          const rec = { caVang: ca, ketQuaChinh, ketQuaTrongNhom, cham, phanLoaiSai, actualModel };
          ghiCheckpoint(ckptFile, rec);
          console.log(`[${model}][vang][${idx + 1}/${boDeVang.length}] ${ca.id} -> ${cham.ketLuan} (${ketQuaChinh.ma8So || ketQuaChinh.maDaChot || ketQuaChinh.lyDo}, ${(ketQuaChinh.thoiGianMs / 1000).toFixed(1)}s, ${actualModel})`);
          return rec;
        });
        for (const r of res) if (r) vangResults.push(r);
      }

      if (args.boDe === 'khach' || args.boDe === 'ca-hai') {
        console.log(`=== [${model}] Chạy Bộ đề 2 (${boDeKhach.length} ca khách thật, conc=${conc}) ===`);
        const res = await chayDanhSachSongSong(boDeKhach, conc, async (ca, idx) => {
          const ckptFile = path.join(modelDir, 'khach', `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`);
          const cached = docCheckpoint(ckptFile);
          if (cached) {
            actualModelsSeen.add(cached.actualModel);
            const soSanh = soSanhHeCuKhachThat(ca, cached.ketQuaChinh);
            return { ...cached, caKhach: ca, soSanh };
          }
          if (args.chiSinhBaoCao) return null;

          const ketQuaChinh = await diBangMotCa(ca.moTa, { duLieu, traLoiFn });
          const soSanh = soSanhHeCuKhachThat(ca, ketQuaChinh);
          const actualModel = ketQuaChinh.actualModels?.[0] || expectedActual;
          actualModelsSeen.add(actualModel);

          const rec = { caKhach: ca, ketQuaChinh, soSanh, actualModel };
          ghiCheckpoint(ckptFile, rec);
          console.log(`[${model}][khach][${idx + 1}/${boDeKhach.length}] ${ca.id} -> ${ketQuaChinh.ketQua} (${ketQuaChinh.ma8So || ketQuaChinh.maDaChot || ketQuaChinh.lyDo}, khacHeCu=${soSanh.khacHeCu}, ${(ketQuaChinh.thoiGianMs / 1000).toFixed(1)}s)`);
          return rec;
        });
        for (const r of res) if (r) khachResults.push(r);
      }
    } catch (err) {
      if (err?.code === 'QUOTA_EXCEEDED') {
        console.error(`[QUOTA_EXCEEDED] Dừng có trật tự trên mô hình ${model}: ${err.message}`);
        process.exit(3);
      }
      throw err;
    }

    ketQuaTheoModel[model] = {
      actualModel: [...actualModelsSeen][0] || expectedActual,
      vang: vangResults,
      khach: khachResults,
    };
  }

  // Tự động đọc mẫu chạy một phần (nếu có trong cacheDir, vd claude-opus-5-5-high trước khi chạm trần hạn mức)
  const mauChayMotPhan = [];
  if (!args.models.includes('claude-opus-5-5-high')) {
    const opusDir = path.join(args.cacheDir, khoaThuMucAnToan('claude-opus-5-5-high'));
    const vangDir = path.join(opusDir, 'vang');
    const khachDir = path.join(opusDir, 'khach');
    if (fs.existsSync(vangDir)) {
      const pVang = [];
      for (const ca of boDeVang) {
        const ck = docCheckpoint(path.join(vangDir, `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`));
        if (ck) {
          const cham = chamCaVang(ca, ck.ketQuaChinh);
          const phanLoaiSai = cham.ketLuan === 'SAI'
            ? phanLoaiGocSai({ caVang: ca, ketQuaChinh: ck.ketQuaChinh, ketQuaTrongNhom: ck.ketQuaTrongNhom })
            : null;
          pVang.push({ ...ck, caVang: ca, cham, phanLoaiSai });
        }
      }
      const pKhach = [];
      if (fs.existsSync(khachDir)) {
        for (const ca of boDeKhach) {
          const ck = docCheckpoint(path.join(khachDir, `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`));
          if (ck) pKhach.push({ ...ck, caKhach: ca, soSanh: soSanhHeCuKhachThat(ca, ck.ketQuaChinh) });
        }
      }
      if (pVang.length > 0) {
        mauChayMotPhan.push({ actualModel: 'claude-opus-5-5-high', vang: pVang, khach: pKhach });
      }
    }
  }

  const md = dungBaoCaoV10({
    ketQuaTheoModel,
    boDeVang,
    boDeKhach,
    ngayDo: ngayHomNayVN(),
    mauChayMotPhan,
  });
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, md, 'utf8');
  console.log(`ĐÃ GHI BÁO CÁO: ${args.out} (${md.length} ký tự, số dấu phần trăm = ${(md.match(/%/g) || []).length})`);
  console.log('CHAY_DO_V1_0_DONE');
}
