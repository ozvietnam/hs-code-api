// lib/tri-thuc/phan-vai-cau-hoi.js — Đơn vị S5 (docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md):
//   1. ganVaiTroCauHoi(cauHoi, nguCanh): gắn 3 trường tương thích ngược cho nextAction.questions[]
//      - vaiTroNguoiTraLoi: KHACH_MUA | NHA_CUNG_CAP | CHUYEN_VIEN_XNK
//      - hinhThucThuThap:   CHON_1_CHAM | CHUP_TEM_NHAN | TAI_MSDS_CATALOG | NHAP_THONG_SO_SO
//      - canCuCau:          [{ idCau, trich }] có thật trong data/luat-goc/ (ghim-toa-do)
//   2. tinhBacDaChungMinh(dauVao): tính bacDaChungMinh (null | 2 | 4 | 6 | 8) độc lập hoàn toàn với results[0].hsLevel,
//      tuân thủ STATUS_MAP (lib/legal-basis.js) và quy tắc "mã chắc" (docs/hop-dong/ket-qua-phan-loai.md).
'use strict';

const { STATUS_MAP } = require('../legal-basis');
const { chu, ghim } = require('./ghim-toa-do');
const { kiemVet } = require('./kiem-vet');

const VAI_TRO = Object.freeze({
  KHACH_MUA: 'KHACH_MUA',
  NHA_CUNG_CAP: 'NHA_CUNG_CAP',
  CHUYEN_VIEN_XNK: 'CHUYEN_VIEN_XNK',
});

const HINH_THUC_THU_THAP = Object.freeze({
  CHON_1_CHAM: 'CHON_1_CHAM',
  CHUP_TEM_NHAN: 'CHUP_TEM_NHAN',
  TAI_MSDS_CATALOG: 'TAI_MSDS_CATALOG',
  NHAP_THONG_SO_SO: 'NHAP_THONG_SO_SO',
});

const NHAN_HIEN_THI = Object.freeze({
  CHUA_XAC_DINH: 'Chưa xác định được mã — cần chuyên viên / thử lại',
  DU_KIEN_CHUA_CHOT: 'Dự kiến — chưa chốt',
  DU_KIEN_8_SO_CHUA_CHOT: 'Dự kiến mã 8 số — chưa chốt',
  DA_CHOT_CHO_XAC_NHAN: 'Mã đã chốt (chờ người khai xác nhận)',
});

const RE_CHUYEN_VIEN = /chuyên\s*viên\s*xnk|mâu\s*thuẫn\s*ngữ\s*nghĩa|mâu\s*thuẫn\s*giữa|phát\s*hiện\s*mâu\s*thuẫn|xác\s*nhận\s*bản\s*chất|ranh\s*giới\s*bộ\s*phận|chú\s*giải\s*\d|(?<![\p{L}\p{N}_])phần\s+(?:xxi|xx|xix|xviii|xvii|xvi|xv|xiv|xiii|xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii|i)(?![\p{L}\p{N}_])|sơ\s*đồ\s*khối|bản\s*vẽ\s*cấu\s*tạo|đối\s*chiếu\s*luật/iu;
const RE_MUC_DICH_KHACH = /mục\s*đích\s*sử\s*dụng|gia\s*dụng|hộ\s*gia\s*đình|công\s*nghiệp|thương\s*mại|môi\s*trường\s*lắp\s*đặt|tình\s*trạng\s*(?:mới|cũ)|đã\s*qua\s*sử\s*dụng|quy\s*mô|domestic|industrial/iu;
const RE_THONG_SO_NCC = /tem\s*nhãn|ảnh\s*tem|tem\s*máy|mã\s*hiệu|\bmodel\b|công\s*suất|điện\s*áp|rated\s*output|\bwatts?\b|\bkw\b|\bvac\b|\bvdc\b|thông\s*số\s*kỹ\s*thuật|bảng\s*thông\s*số|bảng\s*mạch|(?:thành\s*phần\s*)?(?:chất|vật)\s*liệu|hàm\s*lượng|độ\s*tinh\s*khiết|mã\s*cas|\bmsds\b|nhà\s*sản\s*xuất/iu;
const RE_CHUP_TEM = /tem\s*nhãn|ảnh\s*tem|tem\s*máy|chụp\s*(?:ảnh|tem)/iu;
const RE_TAI_LIEU_KT = /\bmsds\b|\bcatalog\b|tài\s*liệu\s*kỹ\s*thuật|bản\s*vẽ\s*cấu\s*tạo|sơ\s*đồ\s*khối|thành\s*phần|hàm\s*lượng|độ\s*tinh\s*khiết|mã\s*cas/iu;
const RE_NHAP_SO = /nhập\s*(?:số|trị\s*số|thông\s*số)|công\s*suất|điện\s*áp|dung\s*tích|kích\s*thước|đường\s*kính|trọng\s*lượng/iu;

function gopVanBanLuaChon(ds) {
  if (!Array.isArray(ds)) return '';
  return ds
    .map((muc) => {
      if (typeof muc === 'string') return muc;
      if (muc && typeof muc === 'object') {
        return [muc.labelVi, muc.nhan, muc.ten, muc.noiDung, muc.value].filter(Boolean).join(' ');
      }
      return '';
    })
    .filter(Boolean)
    .join(' ');
}

function laCauXacNhanMauThuanHaiNhom4(vanBan) {
  const s = String(vanBan || '');
  if (!/(?:xác\s*nhận|mâu\s*thuẫn)/iu.test(s)) return false;
  const nhom4 = new Set();
  for (const m of s.matchAll(/(?<!\d)(\d{2})\.(\d{2})(?!\.\d|\d)/g)) {
    nhom4.add(`${m[1]}${m[2]}`);
  }
  for (const m of s.matchAll(/\bnhóm\s+(\d{4})\b/giu)) {
    nhom4.add(m[1]);
  }
  return nhom4.size >= 2;
}

function gomCanCuCau(cauHoi, nguCanh) {
  const ketQua = [];
  const daThem = new Set();

  const themId = (rawId, rawTrich) => {
    const idCau = String(rawId || '').trim();
    if (!idCau || daThem.has(idCau)) return;
    const goc = chu(idCau);
    if (goc == null) return;
    let trich = rawTrich != null ? String(rawTrich) : goc;
    const kqGhim = ghim(idCau, trich);
    if (!kqGhim.ok) {
      if (rawTrich != null) return;
      trich = goc;
    }
    daThem.add(idCau);
    ketQua.push({ idCau, trich });
  };

  if (Array.isArray(cauHoi?.canCuCau)) {
    for (const c of cauHoi.canCuCau) {
      if (c && typeof c === 'object') themId(c.idCau || c.id, c.trich ?? c.cau);
    }
  }
  if (typeof cauHoi?.nguon === 'string') {
    themId(cauHoi.nguon);
  } else if (Array.isArray(cauHoi?.nguon)) {
    for (const n of cauHoi.nguon) themId(n);
  }
  if (cauHoi?.idCau) themId(cauHoi.idCau, cauHoi.trich);

  if (Array.isArray(cauHoi?.trich)) {
    for (const t of cauHoi.trich) {
      if (t && typeof t === 'object') themId(t.idCau || t.id, t.trich ?? t.cau);
    }
  }

  for (const buoc of nguCanh?.vetDaKiem?.vet || []) {
    for (const t of buoc?.trich || []) {
      if (t && typeof t === 'object') themId(t.idCau || t.id, t.trich ?? t.cau);
    }
  }

  // Bổ sung nút biểu từ ứng viên nếu câu hỏi chưa đủ căn cứ hoặc để đối chiếu các nhóm cạnh tranh
  for (const r of nguCanh?.results || []) {
    const ma = String(r?.hs || '').replace(/\D/g, '');
    if (ma.length >= 4) themId(`bieu:${ma.slice(0, 4)}#1`);
    if (ketQua.length === 0 && ma.length >= 6) themId(`bieu:${ma.slice(0, 6)}#1`);
    if (ketQua.length === 0 && ma.length === 8) themId(`bieu:${ma}#1`);
  }

  return ketQua;
}

/**
 * Gắn vai trò người trả lời, hình thức thu thập và căn cứ câu luật cho một câu hỏi trong nextAction.questions[].
 * Giữ nguyên toàn bộ trường hiện có của câu hỏi để tương thích ngược.
 */
function ganVaiTroCauHoi(cauHoi = {}, nguCanh = {}) {
  const goc = cauHoi && typeof cauHoi === 'object' ? cauHoi : {};
  const dsOptionsVi = Array.isArray(goc.optionsVi)
    ? goc.optionsVi
    : (goc.optionsVi && typeof goc.optionsVi === 'object' ? Object.values(goc.optionsVi) : []);
  const dsLuaChon = [
    ...(Array.isArray(goc.options) ? goc.options : []),
    ...dsOptionsVi,
    ...(Array.isArray(goc.luaChon) ? goc.luaChon : []),
  ];
  const chonText = gopVanBanLuaChon(dsLuaChon);
  const mucTieu = [
    goc.factKey,
    goc.attribute,
    goc.khoa,
    goc.questionVi,
    goc.noiDung,
    goc.cauHoi,
  ].filter(Boolean).join(' ');
  const boSung = [goc.whereToFind, chonText].filter(Boolean).join(' ');
  const toanVan = `${mucTieu} ${boSung}`.trim();
  const lyDoReview = Array.isArray(nguCanh?.review?.reasons) ? nguCanh.review.reasons.join(' ') : '';
  const khoaText = String(goc.khoa || '');

  let vaiTroNguoiTraLoi;
  let hinhThucThuThap;

  const canChuyenVien = (
    goc.vaiTroNguoiTraLoi === VAI_TRO.CHUYEN_VIEN_XNK
    || khoaText === 'banChatVaNguyenLy'
    || /^mauThuanB0/i.test(khoaText)
    || nguCanh?.lyDoDung === 'MAU_THUAN_TEN_VA_MODEL'
    || goc.mauThuanNguNghia === true
    || RE_CHUYEN_VIEN.test(`${toanVan} ${lyDoReview}`)
    || laCauXacNhanMauThuanHaiNhom4(toanVan)
  );

  if (canChuyenVien) {
    vaiTroNguoiTraLoi = VAI_TRO.CHUYEN_VIEN_XNK;
    hinhThucThuThap = goc.vaiTroNguoiTraLoi === VAI_TRO.CHUYEN_VIEN_XNK
      ? (goc.hinhThucThuThap || HINH_THUC_THU_THAP.TAI_MSDS_CATALOG)
      : (goc.hinhThucThuThap && goc.vaiTroNguoiTraLoi !== VAI_TRO.KHACH_MUA
        ? goc.hinhThucThuThap
        : HINH_THUC_THU_THAP.TAI_MSDS_CATALOG);
  } else if (RE_MUC_DICH_KHACH.test(mucTieu) && !RE_THONG_SO_NCC.test(mucTieu)) {
    vaiTroNguoiTraLoi = VAI_TRO.KHACH_MUA;
    hinhThucThuThap = HINH_THUC_THU_THAP.CHON_1_CHAM;
  } else if (RE_THONG_SO_NCC.test(toanVan) || goc.vaiTroNguoiTraLoi === VAI_TRO.NHA_CUNG_CAP) {
    vaiTroNguoiTraLoi = VAI_TRO.NHA_CUNG_CAP;
    if (RE_CHUP_TEM.test(boSung) || RE_CHUP_TEM.test(mucTieu)) {
      hinhThucThuThap = HINH_THUC_THU_THAP.CHUP_TEM_NHAN;
    } else if (RE_TAI_LIEU_KT.test(toanVan)) {
      hinhThucThuThap = HINH_THUC_THU_THAP.TAI_MSDS_CATALOG;
    } else if (RE_NHAP_SO.test(toanVan) && dsLuaChon.length === 0) {
      hinhThucThuThap = HINH_THUC_THU_THAP.NHAP_THONG_SO_SO;
    } else {
      hinhThucThuThap = HINH_THUC_THU_THAP.CHUP_TEM_NHAN;
    }
  } else {
    vaiTroNguoiTraLoi = VAI_TRO.KHACH_MUA;
    hinhThucThuThap = dsLuaChon.length === 0 && RE_NHAP_SO.test(toanVan)
      ? HINH_THUC_THU_THAP.NHAP_THONG_SO_SO
      : HINH_THUC_THU_THAP.CHON_1_CHAM;
  }

  return {
    ...goc,
    vaiTroNguoiTraLoi,
    hinhThucThuThap,
    canCuCau: gomCanCuCau(goc, nguCanh),
  };
}

function rutBacTuVet(vetObj) {
  if (!vetObj || typeof vetObj !== 'object') return { dat: false, bac: null };

  // Nếu đầu vào đã kèm kết quả kiểm vết (từ bộ phân loại hoặc mẫu kiểm chứng)
  if (typeof vetObj.dat === 'boolean') {
    if (!vetObj.dat) return { dat: false, bac: null };
    const b = vetObj.bacCaoNhatDat;
    if (b === 2 || b === 4 || b === 6 || b === 8) return { dat: true, bac: b };
  }

  // Nếu chỉ truyền mảng vết thô chưa đánh giá: chạy thật qua lib/tri-thuc/kiem-vet.js
  if (Array.isArray(vetObj.vet) && vetObj.vet.length > 0) {
    const kq = kiemVet(vetObj);
    if (!kq.dat) return { dat: false, bac: null };
    let maxBac = null;
    for (const buoc of kq.vet || []) {
      const m = /^bieu:(\d{2,8})$/.exec(String(buoc?.chon || ''));
      const b = m ? m[1].length : (typeof buoc?.bac === 'number' ? buoc.bac : null);
      if ((b === 2 || b === 4 || b === 6 || b === 8) && (maxBac === null || b > maxBac)) {
        maxBac = b;
      }
    }
    return { dat: maxBac !== null, bac: maxBac };
  }

  return { dat: false, bac: null };
}

/**
 * Tính bacDaChungMinh (null | 2 | 4 | 6 | 8) tách hoàn toàn khỏi độ dài mã đoán đầu danh sách.
 * Tuân thủ STATUS_MAP (lib/legal-basis.js) và quy tắc "mã chắc" (docs/hop-dong/ket-qua-phan-loai.md).
 */
function tinhBacDaChungMinh(dauVao = {}) {
  const status = dauVao?.status || null;
  const trangThaiPhapLy = STATUS_MAP[status] || 'CHUA_XAC_DINH_DUOC';
  const biLoiHoacXuongCap = Boolean(
    !STATUS_MAP[status]
    || status === 'NEEDS_EXPERT'
    || status === 'NO_CANDIDATES'
    || dauVao?.nextAction?.type === 'RETRY'
    || dauVao?.degraded === true
    || dauVao?.crossCheck?.secondDegraded === true
    || dauVao?.engine?.error
    || dauVao?.llmError
  );

  if (biLoiHoacXuongCap) {
    return {
      trangThaiPhapLy,
      bacDaChungMinh: null,
      maChot: false,
      hienThiBatBuoc: NHAN_HIEN_THI.CHUA_XAC_DINH,
    };
  }

  const ketQuaVet = rutBacTuVet(dauVao?.vetDaKiem || dauVao?.vetKiemTra);
  const bacTho = ketQuaVet.dat ? ketQuaVet.bac : null;

  // Đủ 4 điều kiện mục 1 ket-qua-phan-loai.md VÀ kiểm vết đạt bậc 8 mới được tính là mã đã chốt
  const dsKetQua = Array.isArray(dauVao?.results) ? dauVao.results : [];
  const khongCoKetQua = Array.isArray(dauVao?.results) && dauVao.results.length === 0;
  const dauTien = dsKetQua.length > 0 ? dsKetQua[0] : null;
  const maDau8So = /^\d{8}$/.test(String(dauTien?.hs || '').replace(/\D/g, ''));
  const duDieuKienChot = Boolean(
    !khongCoKetQua
    && status === 'RESOLVED_BY_TABLE'
    && maDau8So
    && dauTien?.duKien !== true
    && dauVao?.review?.needed !== true
    && bacTho === 8
  );

  if (duDieuKienChot) {
    return {
      trangThaiPhapLy,
      bacDaChungMinh: 8,
      maChot: true,
      hienThiBatBuoc: NHAN_HIEN_THI.DA_CHOT_CHO_XAC_NHAN,
    };
  }

  // NEED_FACTS / REVIEW hoặc RESOLVED_BY_TABLE chưa đủ 4 điều kiện: không bao giờ báo bậc 8
  const bacGioiHan = bacTho === 8 ? 6 : bacTho;
  const hienThiBatBuoc = bacGioiHan === 6
    ? NHAN_HIEN_THI.DU_KIEN_8_SO_CHUA_CHOT
    : NHAN_HIEN_THI.DU_KIEN_CHUA_CHOT;

  return {
    trangThaiPhapLy,
    bacDaChungMinh: bacGioiHan,
    maChot: false,
    hienThiBatBuoc,
  };
}

module.exports = {
  VAI_TRO,
  HINH_THUC_THU_THAP,
  NHAN_HIEN_THI,
  ganVaiTroCauHoi,
  tinhBacDaChungMinh,
};
