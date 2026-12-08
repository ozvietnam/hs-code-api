'use strict';
/**
 * lib/tri-thuc/hau-kiem-to-khai-tham-chieu.js — Bộ mẫu hậu kiểm tờ khai tham chiếu ERP (2 trục, 0 LLM):
 *   - Trục 1 (Mã HS): chạy mù (không đưa maDaKhai vào tìm kiếm/đi bậc) -> KHOP / LECH / THIEU_DU_KIEN
 *     kèm canCuCau ghim nguyên văn trong data/luat-goc/; ca KHOP đủ 8 số tạo ứng viên Từ điển chuẩn cuối chuỗi.
 *   - Trục 2 (Mô tả khai báo ECUS): kiểm thừa/thiếu thông số chương (declaration-validator.js),
 *     từ chung chung cấm khai, nhồi mã/lời rao thừa và nguy cơ bị cắt cụt ở mốc 200 ký tự.
 *
 * Bất biến: 0 LLM, 0 mạng, 0 đọc process.env, 0 ghi tệp, 0 chạm api/, 0 ký tự phần trăm ASCII.
 */

const { diBacPhanLoai } = require('./bo-di-bac');
const { hieuHangBuoc0 } = require('./buoc-0-hieu-hang');
const { hopNhatUngVien4So } = require('./hop-nhat-ung-vien');
const { ghim, chu, cheThongTin } = require('./ghim-toa-do');
const { kiemVet } = require('./kiem-vet');
const { ECUS_MAX_LENGTH } = require('./goi-bao-ve-to-khai');
const { validateDeclaration, collectChapterFieldRequirements } = require('../declaration-validator');
const { taxData } = require('../data');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_PHAN_TRAM = new RegExp(`\\s*${KY_TU_PHAN_TRAM}`, 'g');

function sachPhanTramSau(giaTri) {
  if (typeof giaTri === 'string') {
    return giaTri.includes(KY_TU_PHAN_TRAM)
      ? giaTri.replace(RE_PHAN_TRAM, ' phần trăm').replace(/\s+/g, ' ').trim()
      : giaTri;
  }
  if (Array.isArray(giaTri)) return giaTri.map((x) => sachPhanTramSau(x));
  if (giaTri && typeof giaTri === 'object') {
    const kq = {};
    for (const [k, v] of Object.entries(giaTri)) kq[k] = sachPhanTramSau(v);
    return kq;
  }
  return giaTri;
}

let tuDienChuanMod = null;
try {
  tuDienChuanMod = require('./tu-dien-chuan-dau-ra');
} catch {
  tuDienChuanMod = null;
}

const O_KET_QUA = Object.freeze({
  KHOP: 'KHOP',
  LECH: 'LECH',
  THIEU_DU_KIEN: 'THIEU_DU_KIEN',
});

const NHAN_MO_TA = Object.freeze({
  DU_CHUAN: 'DU_CHUAN',
  THIEU_THONG_SO: 'THIEU_THONG_SO',
  THUA_HOAC_MO_HO: 'THUA_HOAC_MO_HO',
  VUA_THIEU_VUA_MO_HO: 'VUA_THIEU_VUA_MO_HO',
});

// Các cảnh báo của validateDeclaration chỉ phát sinh khi thiếu cột metadata tách riêng trên dòng Excel (xuất xứ, ĐVT, tình trạng).
const MA_BO_QUA_TREN_TEN_HANG = new Set(['ORIGIN_MISSING', 'UNIT_MISSING', 'WRONG_CONDITION']);

const RE_TU_CHUNG_CUNG = /\b(?:các loại|hàng khác|hàng tiêu dùng|một số|vài chiếc|nhiều loại|phụ kiện các loại|linh kiện các loại)\b/iu;
const RE_LOI_RAO_THUA = /\b(?:hàng đẹp|giá rẻ|inbox|zalo|hotline|liên hệ|freeship|miễn phí|bảo hành \d+|khuyến mãi)\b/iu;
const RE_MA_HS_NHUNG = /\b\d{4}\.\d{2}\.\d{2}\b|\b\d{8}\b/;
const RE_KET_THUC_LUNG_CHUNG = /(?:,|;|\(|-|\.\.\.|…)$/;

const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

function chuanMa8DaKhai(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 8 || digits.length === 10) return digits.slice(0, 8);
  return null;
}

function rutCanCuGhimTuVet(vet = []) {
  const daThay = new Set();
  const kq = [];
  for (const buoc of Array.isArray(vet) ? vet : []) {
    for (const t of Array.isArray(buoc?.trich) ? buoc.trich : []) {
      const idCau = chuoiSach(t?.id || '');
      const cau = chuoiSach(t?.cau || chu(idCau) || '');
      if (!idCau || !cau || daThay.has(idCau)) continue;
      if (ghim(idCau, cau).ok) {
        daThay.add(idCau);
        kq.push({ idCau, trich: cau });
      }
    }
    const idChon = chuoiSach(buoc?.chon || '');
    if (idChon && !daThay.has(idChon)) {
      const vanBan = chu(idChon);
      if (vanBan && ghim(idChon, vanBan).ok) {
        daThay.add(idChon);
        kq.push({ idCau: idChon, trich: vanBan });
      }
    }
  }
  return kq;
}

function ghimTieuDeNhom(ma4) {
  if (!ma4 || !/^\d{4}$/.test(ma4)) return null;
  const idCau = `bieu:${ma4}`;
  const vanBan = chu(idCau);
  if (!vanBan) return null;
  const r = ghim(idCau, vanBan);
  return r.ok ? { idCau, trich: r.nguyenVan } : null;
}

function kiemTruc2MoTaEcus(tenRaw, tenSach, ma8DaKhai, dsMaHopLe) {
  const canhBaoThuaMoHo = [];
  const biCat200KyTu = tenRaw.length >= 198 && (tenRaw.length > ECUS_MAX_LENGTH || RE_KET_THUC_LUNG_CHUNG.test(tenRaw) || !/[.!?)]$/.test(tenRaw));
  if (biCat200KyTu) {
    canhBaoThuaMoHo.push({
      ma: 'CAT_CUT_200_KY_TU',
      noiDung: `Mô tả dài ${tenRaw.length} ký tự (chạm/vượt trần ${ECUS_MAX_LENGTH} ký tự ECUS), có dấu hiệu bị cắt ngang mất thông số cuối.`,
    });
  }
  if (RE_TU_CHUNG_CUNG.test(tenSach)) {
    canhBaoThuaMoHo.push({
      ma: 'TU_CHUNG_CHUNG_CAM_KHAI',
      noiDung: 'Có cụm từ chung chung ("các loại", "hàng khác", "hàng tiêu dùng"...) dễ bị Hải quan yêu cầu khai bổ sung.',
    });
  }
  if (RE_LOI_RAO_THUA.test(tenSach)) {
    canhBaoThuaMoHo.push({
      ma: 'LOI_RAO_THUA',
      noiDung: 'Có từ ngữ quảng cáo/liên hệ thừa, không phải bản chất kỹ thuật hàng hóa trên tờ khai.',
    });
  }
  if (RE_MA_HS_NHUNG.test(tenSach)) {
    canhBaoThuaMoHo.push({
      ma: 'NHUNG_MA_HS_TRONG_MO_TA',
      noiDung: 'Mô tả có chứa chuỗi 8 số giống mã HS; chỉ khai tên hàng và thông số kỹ thuật.',
    });
  }

  let truongBatBuocThieu = [];
  let truongKhuyenNghiThieu = [];
  let khungChuong = null;

  if (ma8DaKhai && dsMaHopLe) {
    const val = validateDeclaration({ tenHang: tenSach }, ma8DaKhai);
    const cf = collectChapterFieldRequirements({ tenHang: tenSach }, ma8DaKhai);
    if (cf.spec) {
      khungChuong = {
        chuong: cf.spec.chapter,
        nhom: cf.spec.heading,
        coTrongMoTa: cf.present,
        thieuBatBuoc: cf.missing.map((x) => x.key),
      };
      truongBatBuocThieu = cf.missing.map((x) => x.labelVi || x.key);
      truongKhuyenNghiThieu = cf.recommendedMissing.map((x) => x.labelVi || x.key);
    }
    for (const w of Array.isArray(val.warnings) ? val.warnings : []) {
      if (MA_BO_QUA_TREN_TEN_HANG.has(w.code)) continue;
      if (w.code === 'TOO_GENERIC') {
        canhBaoThuaMoHo.push({ ma: 'TOO_GENERIC', noiDung: w.messageVi || 'Mô tả quá ngắn hoặc quá chung chung (< 10 ký tự).' });
      } else if (w.code === 'BRAND_CONFLICT') {
        canhBaoThuaMoHo.push({ ma: 'BRAND_CONFLICT', noiDung: w.messageVi || 'Có dấu hiệu mâu thuẫn thương hiệu/nhãn hiệu.' });
      } else if (w.code === 'NO_CHAPTER_CHECKLIST') {
        canhBaoThuaMoHo.push({ ma: 'CHUA_CO_KHUNG_CHUONG', noiDung: w.messageVi || 'Chưa có checklist chi tiết cho nhóm/chương này.' });
      } else if (w.severity === 'error' && w.field && !truongBatBuocThieu.includes(w.field)) {
        truongBatBuocThieu.push(w.messageVi || w.field);
      }
    }
  }

  const thieuThongSo = truongBatBuocThieu.length > 0;
  const thuaMoHo = canhBaoThuaMoHo.some((c) => c.ma !== 'CHUA_CO_KHUNG_CHUONG');
  let nhanMoTa = NHAN_MO_TA.DU_CHUAN;
  if (thieuThongSo && thuaMoHo) nhanMoTa = NHAN_MO_TA.VUA_THIEU_VUA_MO_HO;
  else if (thieuThongSo) nhanMoTa = NHAN_MO_TA.THIEU_THONG_SO;
  else if (thuaMoHo) nhanMoTa = NHAN_MO_TA.THUA_HOAC_MO_HO;

  return {
    nhanMoTa,
    doDaiKyTu: tenRaw.length,
    biCat200KyTu,
    truongBatBuocThieu,
    truongKhuyenNghiThieu,
    canhBaoThuaMoHo,
    khungChuong,
  };
}

function dungUngVienTuDienChuan({ id, tenSach, kqH4, kqB0, dsMaNhom4, canCuCau, ma8DaKhai }) {
  const soNhomUngVien = Math.max(1, Array.isArray(dsMaNhom4) ? dsMaNhom4.length : 0);
  const goiYTenBanChat = kqB0?.tenBanChatVi || tenSach;
  if (tuDienChuanMod && typeof tuDienChuanMod.ducMucTuDienChuan === 'function') {
    return tuDienChuanMod.ducMucTuDienChuan({
      id,
      tenHang: tenSach,
      tenBanChatVi: goiYTenBanChat,
      soNhomUngVien,
      daDoiChieuDoiThu: true,
      conTranhChapChuaGiai: false,
      cauHoiConThieu: [],
      maHsChot: ma8DaKhai,
      canCuCau,
      vetKiemTra: { vet: kqH4.vet || [] },
    });
  }
  const kv = kiemVet({ vet: kqH4.vet || [] });
  if (!kv.dat || kv.sai !== 0 || canCuCau.length === 0) return null;
  return {
    trangThai: 'DA_DUC_CHUAN',
    mucChuan: {
      id,
      tenHangGoc: tenSach,
      tenBanChatVi: goiYTenBanChat,
      maHsChot: ma8DaKhai,
      canCuCau,
      vetKiemTra: { vet: kqH4.vet || [] },
    },
  };
}

/**
 * Hậu kiểm 1 dòng tờ khai tham chiếu theo 2 trục (Mã HS + Mô tả ECUS), chạy mù mã đã khai.
 */
async function hauKiemMotDongToKhai(dong = {}, tuyChon = {}) {
  const tax = tuyChon.taxMap || (typeof taxData === 'function' ? taxData() : taxData);
  const stt = dong.stt ?? null;
  const tenRaw = chuoiSach(dong.ten ?? dong.tenKhaiBao ?? dong.description ?? '');
  const tenSach = cheThongTin(tenRaw);
  const maDaKhaiGoc = chuoiSach(dong.maDaKhai ?? dong.hsCode ?? '');
  const ma8DaKhai = chuanMa8DaKhai(maDaKhaiGoc);
  const ma4DaKhai = ma8DaKhai ? ma8DaKhai.slice(0, 4) : null;
  const soDong = Number.isFinite(Number(dong.soDong)) && Number(dong.soDong) >= 1 ? Math.floor(Number(dong.soDong)) : 1;
  const maTonTaiTrongBieu = Boolean(ma8DaKhai && tax[ma8DaKhai]);

  const moTaEcus = kiemTruc2MoTaEcus(tenRaw, tenSach, ma8DaKhai, maTonTaiTrongBieu);

  if (tenSach.length < 2) {
    return sachPhanTramSau({
      stt,
      tenKhaiBao: tenSach,
      maDaKhai: ma8DaKhai || maDaKhaiGoc || null,
      soDong,
      o: O_KET_QUA.THIEU_DU_KIEN,
      lyDo: 'MO_TA_RONG_SAU_TAY_PII',
      maTheoLuat: null,
      nhom4TheoLuat: null,
      khopNhom4: false,
      canCuCau: [],
      duKienPhanLoaiThieu: ['Mô tả hàng hóa quá ngắn hoặc rỗng sau khi che định danh cá nhân.'],
      cauHoiGoiY: [],
      moTaEcus,
      ungVienTuDienChuan: null,
    });
  }

  // Trục 1 (Chạy mù tuyệt đối — không truyền ma8DaKhai vào tìm kiếm / đi bậc)
  let ketQuaCuaTat = null;
  if (tuDienChuanMod && Array.isArray(tuyChon.khoTuDienChuan) && tuyChon.khoTuDienChuan.length > 0) {
    ketQuaCuaTat = tuDienChuanMod.traCuaTatTuDienChuan(
      { moTaKhach: tenSach, thuocTinhDaXacMinh: dong.thuocTinhDaXacMinh || {} },
      tuyChon.khoTuDienChuan,
      { taxMap: tax },
    );
  }

  const kqB0 = hieuHangBuoc0(tenSach);
  const pheu = (kqB0.choPhepTimUngVien === false || kqB0.tranBacChoPhep === 0)
    ? { ungVien4So: [] }
    : await hopNhatUngVien4So({
        truyVan: kqB0.cauTruyVanCuaA || tenSach,
        ketQuaCongB0: kqB0,
        gioiHanNhom: 15,
      });

  const kqH4 = await diBacPhanLoai(
    { tenHang: tenSach, moTa: tenSach, ...(dong.thuocTinhDaXacMinh ? { duKien: dong.thuocTinhDaXacMinh } : {}) },
    {
      dungPheu7Kenh: true,
      dauBangBac4: true,
      kemRuiRo: false,
      hieuHangBuoc0: () => kqB0,
      hopNhatUngVien4So: async () => pheu,
      ...(typeof tuyChon.chonBuoc === 'function' ? { chonBuoc: tuyChon.chonBuoc } : {}),
      ...(tuyChon.optsH4 || {}),
    },
  );

  const dsMaNhom4 = Array.isArray(pheu?.ungVien4So) ? pheu.ungVien4So.map((x) => (typeof x === 'string' ? x : x?.ma4)).filter(Boolean) : [];
  const canCuTuVet = rutCanCuGhimTuVet(kqH4.vet || []);
  const vetCuoi = Array.isArray(kqH4.vet) && kqH4.vet.length > 0 ? kqH4.vet[kqH4.vet.length - 1] : null;
  const maVetCuoi = String(vetCuoi?.chon || '').replace(/^bieu:/, '').replace(/:td\d+/g, '');

  let o = O_KET_QUA.THIEU_DU_KIEN;
  let lyDo = 'CHUA_DU_DU_KIEN_CHOT_MA';
  let maTheoLuat = kqH4.maChot || null;
  let nhom4TheoLuat = maTheoLuat ? maTheoLuat.slice(0, 4) : (maVetCuoi ? maVetCuoi.slice(0, 4) : (dsMaNhom4[0] || null));
  let canCuCau = [...canCuTuVet];
  let ungVienTuDienChuan = null;

  if (!ma8DaKhai || !maTonTaiTrongBieu) {
    const canCuUngVien = ghimTieuDeNhom(dsMaNhom4[0] || nhom4TheoLuat);
    if (canCuUngVien && !canCuCau.some((x) => x.idCau === canCuUngVien.idCau)) {
      canCuCau.push(canCuUngVien);
    }
    if (canCuCau.length > 0) {
      o = O_KET_QUA.LECH;
      lyDo = 'MA_DA_KHAI_KHONG_CO_TRONG_BIEU_HIEN_HANH';
    } else {
      lyDo = 'MA_DA_KHAI_KHONG_HOP_LE_VA_THIEU_CAN_CU';
    }
  } else if (ketQuaCuaTat && ketQuaCuaTat.trangThai === 'TRUNG_TU_DIEN_CHUAN' && Array.isArray(ketQuaCuaTat.canCuCau) && ketQuaCuaTat.canCuCau.length > 0) {
    canCuCau = ketQuaCuaTat.canCuCau;
    maTheoLuat = ketQuaCuaTat.maHsChot;
    nhom4TheoLuat = maTheoLuat.slice(0, 4);
    o = maTheoLuat === ma8DaKhai ? O_KET_QUA.KHOP : O_KET_QUA.LECH;
    lyDo = o === O_KET_QUA.KHOP ? 'KHOP_QUA_TU_DIEN_CHUAN_DA_KIEM_VET' : 'LECH_SO_VOI_TU_DIEN_CHUAN_DA_KIEM_VET';
  } else if (kqH4.daChot === true && kqH4.kiemVet?.dat === true && canCuTuVet.length > 0) {
    maTheoLuat = kqH4.maChot;
    nhom4TheoLuat = maTheoLuat.slice(0, 4);
    if (maTheoLuat === ma8DaKhai) {
      o = O_KET_QUA.KHOP;
      lyDo = 'KHOP_DU_8_SO_VA_KIEM_VET';
      const duc = dungUngVienTuDienChuan({
        id: `hk-${stt ?? 'row'}-${ma8DaKhai}`,
        tenSach,
        kqH4,
        kqB0,
        dsMaNhom4,
        canCuCau,
        ma8DaKhai,
      });
      if (duc && duc.trangThai === 'DA_DUC_CHUAN') {
        ungVienTuDienChuan = duc.mucChuan;
      }
    } else {
      o = O_KET_QUA.LECH;
      lyDo = 'LECH_MA_8_SO_DA_CHUNG_MINH';
    }
  } else if (maVetCuoi && maVetCuoi.length >= 4 && !ma8DaKhai.startsWith(maVetCuoi) && canCuTuVet.length > 0) {
    o = O_KET_QUA.LECH;
    lyDo = `LECH_NGAY_TAI_BAC_${maVetCuoi.length}_SO`;
  } else if (dsMaNhom4.length > 0 && !dsMaNhom4.includes(ma4DaKhai)) {
    const canCuKhai = ghimTieuDeNhom(ma4DaKhai);
    const canCuPheu = ghimTieuDeNhom(dsMaNhom4[0]);
    if (canCuKhai) canCuCau.push(canCuKhai);
    if (canCuPheu && canCuPheu.idCau !== canCuKhai?.idCau) canCuCau.push(canCuPheu);
    if (canCuCau.length > 0) {
      o = O_KET_QUA.LECH;
      lyDo = 'PHEU_7_KENH_KHONG_CHUA_NHOM_DA_KHAI';
      nhom4TheoLuat = dsMaNhom4[0];
    }
  }

  // Bảo vệ bất biến: cấm trả KHOP hoặc LECH nếu thiếu câu luật ghim nguyên văn.
  if ((o === O_KET_QUA.KHOP || o === O_KET_QUA.LECH) && canCuCau.length === 0) {
    o = O_KET_QUA.THIEU_DU_KIEN;
    lyDo = 'HA_CAP_DO_THIEU_CAN_CU_CAU';
  }

  const khopNhom4 = Boolean(
    ma4DaKhai
    && (
      nhom4TheoLuat === ma4DaKhai
      || dsMaNhom4.includes(ma4DaKhai)
      || maVetCuoi.startsWith(ma4DaKhai)
    ),
  );

  const cauHoiH4 = (kqH4.cauHoi || []).map((q) => chuoiSach(q?.noiDung || '')).filter(Boolean);
  const cauHoiB0 = (kqB0?.cauHoiMoCua4So || []).map((q) => chuoiSach(q?.noiDung || '')).filter(Boolean);
  const cauHoiGoiY = [...new Set([...cauHoiH4, ...cauHoiB0])];

  const duKienPhanLoaiThieu = o === O_KET_QUA.THIEU_DU_KIEN
    ? [...new Set([
      ...(kqH4.lyDoDung ? [kqH4.lyDoDung] : []),
      ...moTaEcus.truongBatBuocThieu,
    ])]
    : [];

  return sachPhanTramSau({
    stt,
    tenKhaiBao: tenSach,
    maDaKhai: ma8DaKhai,
    soDong,
    o,
    lyDo,
    maTheoLuat,
    nhom4TheoLuat,
    ungVienNhom4Pheu: dsMaNhom4.slice(0, 8),
    khopNhom4,
    canCuCau,
    duKienPhanLoaiThieu,
    cauHoiGoiY,
    moTaEcus,
    ungVienTuDienChuan,
  });
}

/**
 * Chạy hậu kiểm theo lô nhiều dòng tờ khai tham chiếu và tổng hợp số đo phục vụ trang live ERP.
 */
async function hauKiemLoToKhaiThamChieu(dsDong = [], tuyChon = {}) {
  const t0 = Date.now();
  const danhSach = Array.isArray(dsDong) ? dsDong : [];
  const songSong = Math.max(1, Math.min(8, Number(tuyChon.songSong) || 4));
  const ketQuaTungDong = new Array(danhSach.length);
  let conTro = 0;

  async function worker() {
    while (conTro < danhSach.length) {
      const idx = conTro;
      conTro += 1;
      const raw = danhSach[idx];
      const dong = raw && typeof raw === 'object' ? raw : { ten: String(raw ?? '') };
      ketQuaTungDong[idx] = await hauKiemMotDongToKhai({ stt: dong.stt ?? (idx + 1), ...dong }, tuyChon);
    }
  }

  await Promise.all(Array.from({ length: Math.min(songSong, Math.max(1, danhSach.length)) }, () => worker()));

  let tongLuotToKhai = 0;
  let soKhop = 0;
  let soLech = 0;
  let soThieuDuKien = 0;
  let soKhopNhom4NhungThieuChiTiet = 0;
  let soMoTaDuChuan = 0;
  let soMoTaThieuThongSo = 0;
  let soMoTaThuaMoHo = 0;
  let soBiCat200KyTu = 0;
  const ungVienTuDienChuan = [];

  for (const r of ketQuaTungDong) {
    tongLuotToKhai += r.soDong || 1;
    if (r.o === O_KET_QUA.KHOP) soKhop += 1;
    else if (r.o === O_KET_QUA.LECH) soLech += 1;
    else {
      soThieuDuKien += 1;
      if (r.khopNhom4) soKhopNhom4NhungThieuChiTiet += 1;
    }

    if (r.moTaEcus?.nhanMoTa === NHAN_MO_TA.DU_CHUAN) soMoTaDuChuan += 1;
    else if (r.moTaEcus?.nhanMoTa === NHAN_MO_TA.THIEU_THONG_SO) soMoTaThieuThongSo += 1;
    else soMoTaThuaMoHo += 1;

    if (r.moTaEcus?.biCat200KyTu) soBiCat200KyTu += 1;
    if (r.ungVienTuDienChuan) ungVienTuDienChuan.push(r.ungVienTuDienChuan);
  }

  const danhSachLechUuTien = ketQuaTungDong
    .filter((r) => r.o === O_KET_QUA.LECH)
    .sort((a, b) => (b.soDong - a.soDong) || String(a.stt).localeCompare(String(b.stt)));

  return sachPhanTramSau({
    thongKe: {
      tongDong: ketQuaTungDong.length,
      tongLuotToKhai,
      soKhop,
      soLech,
      soThieuDuKien,
      soKhopNhom4NhungThieuChiTiet,
      soMoTaDuChuan,
      soMoTaThieuThongSo,
      soMoTaThuaMoHo,
      soBiCat200KyTu,
      soUngVienTuDienChuan: ungVienTuDienChuan.length,
      thoiGianMs: Date.now() - t0,
    },
    danhSachLechUuTien,
    ungVienTuDienChuan,
    ketQuaTungDong,
  });
}

module.exports = {
  O_KET_QUA,
  NHAN_MO_TA,
  chuanMa8DaKhai,
  hauKiemMotDongToKhai,
  hauKiemLoToKhaiThamChieu,
};
