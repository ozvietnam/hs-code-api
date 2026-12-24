'use strict';

// lib/tri-thuc/goi-bao-ve-to-khai.js — Mũi S6: Gói bảo vệ tờ khai ECUS tối đa 200 ký tự và Hồ sơ KTSTQ lưu 5 năm.
// Khế ước: docs/hop-dong/s6-bao-ve-ecus-va-ktstq.md
// Thuần tất định: 0 LLM, 0 mạng, 0 ký tự phần trăm trong mã và trong mọi chuỗi đầu ra, 0 cờ viết hoa lạ.

const crypto = require('node:crypto');
const { buildEcus, attrsToDeclaration } = require('../describe-ecus');
const { validateDeclaration } = require('../declaration-validator');
const { buildEvidencePack } = require('../evidence-pack');
const { STATUS_MAP, canCuPhapLy, canCuHoSo, cite, citeChiTieu } = require('../legal-basis');
const { vatReductionOf } = require('../vat-reduction');
const { mfnTemporaryOf } = require('../thue-tam-thoi');
const { taxData } = require('../data');
const { kiemVet } = require('./kiem-vet');
const { chu } = require('./ghim-toa-do');

const PHIEN_BAN_S6 = 's6-bao-ve-ecus-ktstq@1';
const CO_TRIEN_KHAI = 'hs_goi_bao_ve_ecus';
const ECUS_MAX_LENGTH = 200;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_PHAN_TRAM = new RegExp(`\\s*${KY_TU_PHAN_TRAM}`, 'g');
const MAU_SO = '-?(?:[1-9]\\d{0,2}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)';
const RE_NGUONG = new RegExp(`^(.*?)\\s*(<=|>=|≤|≥|<|>)\\s*(${MAU_SO})\\s*(.*?)\\s*$`, 'u');
const RE_PHU_THUOC_MAY_CHU = /của\s+hàng\s+hóa\s+thuộc\s+phân\s+nhóm/iu;
const RE_MA_CHAM = /\b\d{4}\.\d{2}(?:\.\d{2})?\b/g;

// Nhóm cụm phủ định / ghép (<=, >=) PHẢI kiểm trước nhóm nghiêm ngặt (<, >) để tránh đảo chiều bất đẳng thức.
const RE_TRUOC_LE = /(?:<=|không\s+vượt(?:\s+quá)?|không\s+lớn\s+hơn|không\s+cao\s+hơn|không\s+nhiều\s+hơn|không\s+trên|nhỏ\s+hơn\s+hoặc\s+bằng|bé\s+hơn\s+hoặc\s+bằng|ít\s+hơn\s+hoặc\s+bằng|tối\s+đa|không\s+quá|trở\s+xuống)\s*$/u;
const RE_TRUOC_GE = /(?:>=|không\s+nhỏ\s+hơn|không\s+thấp\s+hơn|không\s+bé\s+hơn|không\s+ít\s+hơn|không\s+dưới|lớn\s+hơn\s+hoặc\s+bằng|nhiều\s+hơn\s+hoặc\s+bằng|cao\s+hơn\s+hoặc\s+bằng|tối\s+thiểu|trở\s+lên)\s*$/u;
const RE_TRUOC_LT = /(?:(?<!<)<(?!=)|(?<!không\s+)(?:dưới|nhỏ\s+hơn|bé\s+hơn|ít\s+hơn|thấp\s+hơn)(?!\s+hoặc\s+bằng))\s*$/u;
const RE_TRUOC_GT = /(?:(?<!>)>(?!=)|(?<!không\s+)(?:trên|vượt\s+quá|vượt|lớn\s+hơn|nhiều\s+hơn|cao\s+hơn)(?!\s+hoặc\s+bằng))\s*$/u;
const RE_SAU_LE = /^\s*trở\s+xuống(?![\p{L}\p{N}])/u;
const RE_SAU_GE = /^\s*trở\s+lên(?![\p{L}\p{N}])/u;
const RE_SAU_KHOANG_LECH = /^\s*(?:[-–—~]|đến|tới)\s*-?\d/u;

const TRANG_THAI_BAO_VE = Object.freeze({
  SAN_SANG_KHAI: 'SAN_SANG_KHAI',
  CHUA_DU_CHUNG_CU_CHOT: 'CHUA_DU_CHUNG_CU_CHOT',
  THIEU_CHU_TREN_ECUS: 'THIEU_CHU_TREN_ECUS',
});

/**
 * Đọc cờ triển khai dự kiến trên đường khách (mặc định tắt).
 * Chỉ đọc đúng khóa chữ thường `hs_goi_bao_ve_ecus`, không đổi sang chữ hoa.
 */
function dangBatGoiBaoVeEcus(env = process.env) {
  if (!env || typeof env !== 'object') return false;
  // Windows process.env không phân biệt hoa/thường với hasOwnProperty -> phải đối chiếu đúng khóa qua Object.keys
  if (!Object.keys(env).includes(CO_TRIEN_KHAI)) return false;
  const giaTri = env[CO_TRIEN_KHAI];
  if (giaTri === true) return true;
  if (typeof giaTri !== 'string') return false;
  const chuan = giaTri.trim().toLowerCase();
  return chuan === '1' || chuan === 'true' || chuan === 'on';
}

/** Làm sạch ký tự phần trăm khỏi chuỗi đầu ra theo luật trình bày khế ước S6. */
function sachPhanTramChuoi(s) {
  if (typeof s !== 'string') return s;
  if (!s.includes(KY_TU_PHAN_TRAM)) return s;
  return s.replace(RE_PHAN_TRAM, ' phần trăm').replace(/\s+/g, ' ').trim();
}

/** Quét sâu đối tượng/mảng để bảo đảm toàn bộ đầu ra không chứa ký tự phần trăm. */
function sachPhanTramSau(giaTri) {
  if (typeof giaTri === 'string') return sachPhanTramChuoi(giaTri);
  if (Array.isArray(giaTri)) return giaTri.map((x) => sachPhanTramSau(x));
  if (giaTri && typeof giaTri === 'object') {
    const kq = {};
    for (const [k, v] of Object.entries(giaTri)) {
      kq[k] = sachPhanTramSau(v);
    }
    return kq;
  }
  return giaTri;
}

/** Tuần tự hóa JSON sắp xếp khóa theo thứ tự từ điển để tính sha256 tất định tuyệt đối. */
function jsonChuanSapXep(giaTri) {
  if (giaTri === null || typeof giaTri !== 'object') return JSON.stringify(giaTri);
  if (Array.isArray(giaTri)) return `[${giaTri.map((x) => jsonChuanSapXep(x)).join(',')}]`;
  const khoa = Object.keys(giaTri).filter((k) => giaTri[k] !== undefined).sort();
  return `{${khoa.map((k) => `${JSON.stringify(k)}:${jsonChuanSapXep(giaTri[k])}`).join(',')}}`;
}

function thoatRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Chuyển chuỗi ngày YYYY-MM-DD sang mốc Date giờ Việt Nam (+07:00), kiểm ngày lịch thật. */
function phanTichNgayVn(ngayStr) {
  if (typeof ngayStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ngayStr)) return null;
  const [nam, thang, ngay] = ngayStr.split('-').map(Number);
  const moc = new Date(`${ngayStr}T10:00:00+07:00`);
  if (Number.isNaN(moc.getTime())) return null;
  const vn = new Date(moc.getTime() + 7 * 3600 * 1000);
  if (vn.getUTCFullYear() !== nam || vn.getUTCMonth() + 1 !== thang || vn.getUTCDate() !== ngay) {
    return null;
  }
  return moc;
}

/** Định dạng mã 8 số sang dạng có dấu chấm XXXX.XX.XX để đối chiếu chứng từ máy chủ. */
function dinhDangMaCham(ma8) {
  const so = String(ma8 || '').replace(/\D/g, '');
  if (so.length === 8) return `${so.slice(0, 4)}.${so.slice(4, 6)}.${so.slice(6, 8)}`;
  if (so.length === 6) return `${so.slice(0, 4)}.${so.slice(4, 6)}`;
  return String(ma8 || '').trim();
}

/** Chuẩn hóa văn bản so khớp: Unicode NFC, chữ thường, gom dấu cách, nối số với đơn vị (15 kW == 15kW). */
function chuanHoaKhop(s) {
  return String(s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/\s*\/\s*/g, '/')
    .replace(/(\d)\s+(?=[\p{L}µμ°²³])/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Phân tích số tiếng Việt/quốc tế (vd "0.750" -> 0.75, "8.000" -> 8000, "2.000.000" -> 2000000, "-20" -> -20). */
function phanTichSo(chuoiSo) {
  const s = String(chuoiSo || '').trim();
  if (!s) return Number.NaN;
  if (/^-?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(s)) {
    return Number(s.replace(/\./g, '').replace(',', '.'));
  }
  return Number(s.replace(',', '.'));
}

function soSanhNguong(giaTri, toanTu, nguong) {
  if (!Number.isFinite(giaTri) || !Number.isFinite(nguong)) return false;
  if (toanTu === '<=') return giaTri <= nguong;
  if (toanTu === '<') return giaTri < nguong;
  if (toanTu === '>=') return giaTri >= nguong;
  if (toanTu === '>') return giaTri > nguong;
  return false;
}

/** Kiểm khoảng [thap, cao] nằm trọn trong miền thỏa mãn bất đẳng thức ngưỡng. */
function soSanhKhoangNguong(thap, cao, toanTu, nguong) {
  if (!Number.isFinite(thap) || !Number.isFinite(cao) || !Number.isFinite(nguong)) return false;
  const minVal = Math.min(thap, cao);
  const maxVal = Math.max(thap, cao);
  if (toanTu === '<=') return maxVal <= nguong;
  if (toanTu === '<') return maxVal < nguong;
  if (toanTu === '>=') return minVal >= nguong;
  if (toanTu === '>') return minVal > nguong;
  return false;
}

/** Kiểm cụm từ đã chuẩn hóa có xuất hiện nguyên vẹn theo ranh giới chữ/số hay không. */
function coCumTrongChu(vanBanChuan, cumChuan) {
  if (!vanBanChuan || !cumChuan) return false;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${thoatRegex(cumChuan)}(?![\\p{L}\\p{N}])`, 'u');
  return re.test(vanBanChuan);
}

/** Kiểm một điều kiện quyết định trên chuỗi ECUS (hỗ trợ khớp cụm chuẩn hóa, ngưỡng số âm/thập phân/nghìn và khoảng giá trị). */
function khopMotDieuKien(moTa, dieuKien) {
  const dkGoc = sachPhanTramChuoi(String(dieuKien || '').trim());
  if (!dkGoc) return true;
  const moTaSach = sachPhanTramChuoi(String(moTa || ''));
  const moTaChuan = chuanHoaKhop(moTaSach);
  const dkChuan = chuanHoaKhop(dkGoc);
  if (coCumTrongChu(moTaChuan, dkChuan)) return true;

  // Kiểm nhánh điều kiện ngưỡng số: "<tên chỉ tiêu> <=|<|>=|> <ngưỡng> <đơn vị>"
  const dkNfc = dkGoc.normalize('NFC').toLowerCase().replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/\s+/g, ' ').trim();
  const m = RE_NGUONG.exec(dkNfc);
  if (!m) return false;

  const chiTieuChuan = chuanHoaKhop(m[1]);
  const toanTu = m[2];
  const nguong = phanTichSo(m[3]);
  const donViChuan = chuanHoaKhop(m[4]);
  if (!Number.isFinite(nguong)) return false;

  const mauDonViTuyChon = donViChuan ? `(?:\\s*${thoatRegex(donViChuan)})?` : '';
  const mauDonViBatBuoc = donViChuan ? `\\s*${thoatRegex(donViChuan)}(?![\\p{L}\\p{N}])` : '(?![\\p{L}\\p{N}])';
  const mauGiaTri = `(${MAU_SO})(?:${mauDonViTuyChon}\\s*(?:[-–—~]|đến|tới)\\s*(${MAU_SO}))?${mauDonViBatBuoc}`;
  const reTim = chiTieuChuan
    ? new RegExp(`(?<![\\p{L}\\p{N}])${thoatRegex(chiTieuChuan)}([^,;]{0,32}?)(?<![\\p{L}\\p{N}])(${mauGiaTri})`, 'gu')
    : new RegExp(`(?<![\\p{L}\\p{N}])(${mauGiaTri})`, 'gu');

  let khop;
  while ((khop = reTim.exec(moTaChuan)) !== null) {
    const doanGiua = chiTieuChuan
      ? String(khop[1] || '').trim()
      : moTaChuan.slice(Math.max(0, khop.index - 32), khop.index).split(/[,;]/).pop().trim();
    const soThuNhatStr = chiTieuChuan ? khop[3] : khop[2];
    const soThuHaiStr = chiTieuChuan ? khop[4] : khop[3];
    const giaTri1 = phanTichSo(soThuNhatStr);
    if (!Number.isFinite(giaTri1)) continue;

    const phanSau = moTaChuan.slice(reTim.lastIndex, reTim.lastIndex + 24);

    // Nếu mô tả ghi khoảng giá trị "a - b" / "a đến b": cả hai đầu mút đều phải nằm trọn trong miền điều kiện
    if (soThuHaiStr !== undefined) {
      const giaTri2 = phanTichSo(soThuHaiStr);
      if (!Number.isFinite(giaTri2)) continue;
      if (soSanhKhoangNguong(giaTri1, giaTri2, toanTu, nguong)) return true;
      continue;
    }

    // Tránh khớp nửa đầu của một khoảng lệch đơn vị (vd "100 mm - 30 cm")
    if (RE_SAU_KHOANG_LECH.test(phanSau)) continue;

    // Xét toán tử trong mô tả: nhóm <= và >= (kèm cụm phủ định/ghép) kiểm TRƯỚC nhóm nghiêm ngặt < và >
    if (RE_TRUOC_LE.test(doanGiua) || RE_SAU_LE.test(phanSau)) {
      if ((toanTu === '<=' && giaTri1 <= nguong) || (toanTu === '<' && giaTri1 < nguong)) return true;
      continue;
    }
    if (RE_TRUOC_GE.test(doanGiua) || RE_SAU_GE.test(phanSau)) {
      if ((toanTu === '>=' && giaTri1 >= nguong) || (toanTu === '>' && giaTri1 > nguong)) return true;
      continue;
    }
    if (RE_TRUOC_LT.test(doanGiua)) {
      if ((toanTu === '<' || toanTu === '<=') && giaTri1 <= nguong) return true;
      continue;
    }
    if (RE_TRUOC_GT.test(doanGiua)) {
      if ((toanTu === '>' || toanTu === '>=') && giaTri1 >= nguong) return true;
      continue;
    }
    if (/[<>]/u.test(doanGiua)) continue;
    if (soSanhNguong(giaTri1, toanTu, nguong)) return true;
  }

  return false;
}

/** Kiểm toàn bộ danh sách điều kiện quyết định trên ô mô tả ECUS tối đa 200 ký tự. */
function kiemDieuKienTrenEcus(moTa200KyTu, dieuKienQuyetDinh = []) {
  const moTa = sachPhanTramChuoi(String(moTa200KyTu || ''));
  const vuotGioiHan = moTa.length > ECUS_MAX_LENGTH;
  const phanHienThiEcus = vuotGioiHan ? moTa.slice(0, ECUS_MAX_LENGTH) : moTa;
  const ds = Array.isArray(dieuKienQuyetDinh) ? dieuKienQuyetDinh : [];
  const dieuKienBiRoi = [];
  for (const dk of ds) {
    const dkSach = sachPhanTramChuoi(String(dk));
    if (!khopMotDieuKien(phanHienThiEcus, dkSach)) {
      dieuKienBiRoi.push(dkSach);
    }
  }
  return {
    dat: !vuotGioiHan && dieuKienBiRoi.length === 0,
    vuotGioiHan,
    doDaiMoTa: moTa.length,
    dieuKienBiRoi,
  };
}

function chuanHoaAttrsAnToan(attrs) {
  // Làm sạch sâu ký tự phần trăm trên mọi trường của attrs TRƯỚC buildEcus để không làm tràn 200 ký tự về sau
  const goc = attrs && typeof attrs === 'object' ? sachPhanTramSau(attrs) : {};
  if (!goc.tinhTrang && !goc.condition) {
    goc.tinhTrang = 'Mới chưa qua sử dụng';
  }
  return goc;
}

function dungThueTaiNgayKhai({ maHs, row, ngayDangKyToKhai, mocNgay, goiCanCuItem }) {
  const mfnNen = row?.mfn != null ? String(row.mfn) : null;
  const acfta = row?.acfta != null ? String(row.acfta) : null;
  const vatInfo = row && mocNgay ? vatReductionOf(row, mocNgay) : null;
  const mfnInfo = row && mocNgay ? mfnTemporaryOf(maHs, { baseRate: mfnNen, now: mocNgay }) : null;

  const mfnTamThoi = mfnInfo?.mfnTemporary?.rate != null ? String(mfnInfo.mfnTemporary.rate) : null;
  const mfnApDung = mfnTamThoi !== null ? mfnTamThoi : mfnNen;
  const mfnTemporaryStatus = mfnInfo?.mfnTemporary
    ? 'DANG_AP_DUNG'
    : (mfnInfo?.mfnTemporaryNote?.status || 'KHONG_AP_DUNG');

  const dsCanCuMfn = Array.isArray(mfnInfo?.mfnTemporary?.legalBasis) ? mfnInfo.mfnTemporary.legalBasis : [];
  const vanBanMfnTamThoi = dsCanCuMfn.length ? dsCanCuMfn[dsCanCuMfn.length - 1] : null;
  const canCuMfn = mfnInfo?.mfnTemporary?.noteVi
    ? sachPhanTramChuoi(mfnInfo.mfnTemporary.noteVi)
    : mfnInfo?.mfnTemporaryNote?.noteVi
      ? sachPhanTramChuoi(mfnInfo.mfnTemporaryNote.noteVi)
      : (row ? 'Biểu thuế nhập khẩu ưu đãi theo NĐ 26/2023/NĐ-CP' : null);

  // Dòng biểu nhiều mức có "*": vatInfo có mà rate null, để trống (câu canCuVat kể các mức), không lấy mức đứng đầu.
  const vatApDung = vatInfo?.rate != null
    ? String(vatInfo.rate)
    : (row?.vat && !vatInfo ? String(row.vat).split('/')[0].trim() : null);
  const vanBanVat = vatInfo?.legalBasis || null;
  const canCuVat = vatInfo?.noteVi
    ? sachPhanTramChuoi(vatInfo.noteVi)
    : vanBanVat
      ? `Áp dụng thuế GTGT ${vatApDung} phần trăm theo ${vanBanVat}`
      : (vatApDung ? `Áp dụng thuế GTGT ${vatApDung} phần trăm theo Biểu thuế hiện hành` : null);

  const chinhSachChuyenNganh = goiCanCuItem?.thue?.policyStatus === 'RECORDED' && goiCanCuItem?.thue?.policyByHs
    ? sachPhanTramChuoi(String(goiCanCuItem.thue.policyByHs))
    : (goiCanCuItem?.thue?.policyStatus || 'CHUA_TRA_CUU');

  return {
    ngayDangKyToKhai: ngayDangKyToKhai || null,
    mfnNen,
    mfnTamThoi,
    mfnApDung,
    mfnTemporaryStatus,
    trangThaiMfnTamThoi: mfnTemporaryStatus,
    vanBanMfnTamThoi,
    canCuMfn,
    acfta,
    vatApDung,
    vanBanVat,
    canCuVat,
    conHieuLucUuDai: Boolean(vatInfo?.eligible === true || mfnInfo?.mfnTemporary),
    chinhSachChuyenNganh,
  };
}

function dungHoSoLuu5Nam({ dieuKienQuyetDinh, thueTaiNgayKhai, row, mayChuBatBuoc, ranhGioiLoaiTru, goiCanCuItem }) {
  const ds = [];
  if (Array.isArray(dieuKienQuyetDinh) && dieuKienQuyetDinh.length > 0) {
    ds.push(`Tài liệu kỹ thuật (catalog chính hãng) xác nhận đủ điều kiện phân loại: ${dieuKienQuyetDinh.join(', ')}`);
  } else {
    ds.push('Tài liệu kỹ thuật (catalog chính hãng) thể hiện cấu tạo, nguyên lý hoạt động và thông số kỹ thuật của hàng hóa');
  }

  ds.push('Hợp đồng ngoại thương, hóa đơn thương mại, vận đơn và phiếu đóng gói của lô hàng');

  if (thueTaiNgayKhai.acfta) {
    ds.push('C/O hợp lệ (ví dụ C/O mẫu E nếu áp dụng thuế suất ưu đãi đặc biệt ACFTA)');
  }

  if (Array.isArray(ranhGioiLoaiTru)) {
    for (const rg of ranhGioiLoaiTru) {
      if (!rg || typeof rg !== 'object') continue;
      const ma = rg.maLoaiTru || rg.idCau || 'nhóm cạnh tranh';
      const lyDo = rg.lyDoLoai || rg.nguyenVan || 'xác nhận bản chất hàng hóa không thuộc mã loại trừ';
      ds.push(`Hồ sơ kỹ thuật và sơ đồ lắp đặt chứng minh không thuộc mã loại trừ ${ma}: ${lyDo}`);
    }
  }

  const tenDongVi = String(row?.vn || '');
  const laBoPhanPhuThuoc = Boolean(mayChuBatBuoc) || RE_PHU_THUOC_MAY_CHU.test(tenDongVi);
  if (laBoPhanPhuThuoc) {
    if (mayChuBatBuoc && typeof mayChuBatBuoc === 'object') {
      const maHienThi = mayChuBatBuoc.maHienThi || dinhDangMaCham(mayChuBatBuoc.maHs);
      const tenMay = mayChuBatBuoc.tenMayChu || 'máy chủ phụ thuộc';
      ds.push(`Chứng từ kỹ thuật, bản vẽ và hợp đồng chứng minh máy chủ là ${tenMay} thuộc mã ${maHienThi} (bắt buộc theo ADR-0004 mục B6)`);
    } else {
      const dsMa = [...new Set(tenDongVi.match(RE_MA_CHAM) || [])];
      const nhanMa = dsMa.length ? dsMa.join(' hoặc ') : tenDongVi.trim();
      ds.push(`Chứng từ kỹ thuật, bản vẽ và hợp đồng chứng minh máy chủ thuộc phân nhóm dẫn chiếu ${nhanMa} (bắt buộc theo ADR-0004 mục B6)`);
    }
  }

  if (goiCanCuItem?.thue?.policyStatus === 'RECORDED' && goiCanCuItem?.thue?.policyByHs) {
    ds.push(`Hồ sơ kiểm tra chuyên ngành và quản lý mặt hàng tại ngày khai: ${sachPhanTramChuoi(String(goiCanCuItem.thue.policyByHs))}`);
  }

  if (thueTaiNgayKhai.ngayDangKyToKhai) {
    ds.push(
      `Bản lưu đối chiếu mức thuế tại ngày đăng ký tờ khai ${thueTaiNgayKhai.ngayDangKyToKhai}`
      + ` (VAT áp dụng ${thueTaiNgayKhai.vatApDung || 'chưa rõ'} phần trăm,`
      + ` MFN áp dụng ${thueTaiNgayKhai.mfnApDung || 'chưa rõ'} phần trăm)`
    );
  }

  return ds;
}

function tomTatGoiCanCu(ep, item) {
  if (!ep || !item) {
    return {
      phienBanGoiCanCu: null,
      khongDungLlm: true,
      coTrongBieu: false,
    };
  }
  return {
    phienBanGoiCanCu: ep.phienBanGoiCanCu || null,
    khongDungLlm: ep.khongDungLlm === true,
    coTrongBieu: item.coTrongBieu === true,
    viTri: {
      trangThai: item.viTri?.trangThai || 'CHUA_TRA_CUU',
      tenDongVi: item.viTri?.tenDong?.vi || null,
      tenDongEn: item.viTri?.tenDong?.en || null,
    },
    chuGiai: {
      trangThai: item.chuGiai?.trangThai || 'CHUA_TRA_CUU',
      soMuc: Array.isArray(item.chuGiai?.items) ? item.chuGiai.items.length : 0,
    },
    loaiKhac: {
      trangThai: item.loaiKhac?.trangThai || 'CHUA_TRA_CUU',
    },
    gir: {
      trangThai: item.gir?.trangThai || 'CHUA_TRA_CUU',
      soTrichDan: Array.isArray(item.gir?.items) ? item.gir.items.length : 0,
    },
    yKienWco: {
      trangThai: item.yKienWco?.trangThai || 'CHUA_TRA_CUU',
      soYKien: Array.isArray(item.yKienWco?.items) ? item.yKienWco.items.length : 0,
    },
    tienLe: {
      trangThai: item.tienLe?.trangThai || 'CHUA_TRA_CUU',
      soTienLe: Array.isArray(item.tienLe?.items) ? item.tienLe.items.length : 0,
    },
    capDeNham: {
      trangThai: item.capDeNham?.trangThai || 'CHUA_TRA_CUU',
      confusedWith: Array.isArray(item.capDeNham?.confusedWith) ? [...item.capDeNham.confusedWith] : [],
    },
    thue: {
      trangThai: item.thue?.trangThai || 'CHUA_TRA_CUU',
      policyStatus: item.thue?.policyStatus || null,
      policyByHs: item.thue?.policyByHs || null,
      ngayHieuLucBieuThue: item.thue?.tariff?.effectiveDate || ep?.phienBanBieuThue?.effectiveDate || null,
    },
  };
}

/**
 * Dựng gói bảo vệ tờ khai ECUS và hồ sơ KTSTQ lưu 5 năm (thuần tất định, 0 LLM, 0 mạng).
 * @param {object} dauVao
 * @returns {object}
 */
function dungGoiBaoVeToKhai(dauVao = {}) {
  const v = dauVao && typeof dauVao === 'object' ? dauVao : {};
  const maHsGoc = String(v.maHs || '').trim();
  const maHsSo = maHsGoc.replace(/\D/g, '');
  const maHs = maHsSo.length === 8 ? maHsSo : maHsGoc;
  const row = maHsSo.length === 8 ? (taxData[maHsSo] || null) : null;

  const statusPhanLoai = String(v.statusPhanLoai || '').trim();
  const trangThaiPhapLy = STATUS_MAP[statusPhanLoai] || 'CHUA_XAC_DINH_DUOC';
  const ngayDangKyToKhai = typeof v.ngayDangKyToKhai === 'string' ? v.ngayDangKyToKhai.trim() : '';
  const mocNgay = phanTichNgayVn(ngayDangKyToKhai);

  // Tái sử dụng buildEcus, attrsToDeclaration và validateDeclaration cho chuỗi ECUS + compliance
  const attrsAnToan = chuanHoaAttrsAnToan(v.attrs);
  const ecusTuDong = buildEcus(maHs, attrsAnToan);
  let compliance = {
    level: ecusTuDong?.level || 'UNKNOWN',
    score: ecusTuDong?.score ?? null,
    missing: Array.isArray(ecusTuDong?.missing) ? [...ecusTuDong.missing] : [],
  };
  try {
    const decl = attrsToDeclaration(attrsAnToan);
    const val = validateDeclaration(decl, maHs, {
      brand: decl.nhanHieu,
      model: decl.model,
      customerDescription: attrsAnToan.congDung,
    });
    if (val && typeof val === 'object') {
      compliance = {
        level: val.level || compliance.level,
        score: val.score ?? compliance.score,
        missing: Array.isArray(val.missingRequired) ? [...val.missingRequired] : compliance.missing,
      };
    }
  } catch { /* giữ kết quả compliance từ buildEcus */ }

  const moTaTruyenSan = typeof v.moTa200KyTu === 'string' && v.moTa200KyTu.trim().length > 0
    ? v.moTa200KyTu.trim()
    : '';
  const moTa200KyTu = sachPhanTramChuoi(moTaTruyenSan || String(ecusTuDong?.description || ''));
  const doDaiMoTa = moTa200KyTu.length;

  // ── Khóa 1: Chứng cứ chốt mã & Kiểm vết ────────────────────────────────────────────────────────────────
  const lyDoKhoa1 = [];
  const goiYKhacPhuc = [];

  if (!row) {
    lyDoKhoa1.push(`Mã HS ${maHs || '(trống)'} không tồn tại trong biểu thuế hiện hành (data/tax.json).`);
    goiYKhacPhuc.push('Đối chiếu lại mã HS 8 số hợp lệ trong biểu thuế hiện hành trước khi đóng gói hồ sơ.');
  }

  if (statusPhanLoai !== 'RESOLVED_BY_TABLE') {
    lyDoKhoa1.push(`Trạng thái phân loại hiện là ${statusPhanLoai || 'KHONG_XAC_DINH'} (${trangThaiPhapLy}), chưa đạt RESOLVED_BY_TABLE.`);
    goiYKhacPhuc.push('Hoàn tất chốt mã theo bảng quy tắc (RESOLVED_BY_TABLE) và bổ sung đủ dữ kiện phân biệt trước khi lên tờ khai.');
  }

  if (v.duKien === true) {
    lyDoKhoa1.push('Mã đang mang cờ dự kiến (duKien = true), chưa phải kết luận chốt.');
    goiYKhacPhuc.push('Xác nhận rõ thông số để gỡ cờ dự kiến trước khi cấp trạng thái sẵn sàng khai.');
  }
  if (v.reviewNeeded === true) {
    lyDoKhoa1.push('Hồ sơ còn cờ cần chuyên viên rà soát (reviewNeeded = true).');
    goiYKhacPhuc.push('Chuyển chuyên viên hải quan rà soát và xác nhận bằng văn bản trước khi khai.');
  }
  if (v.degraded === true) {
    lyDoKhoa1.push('Kết quả phân loại ở chế độ suy giảm (degraded = true), không đủ chứng cứ chốt mã.');
    goiYKhacPhuc.push('Thực hiện lại phân loại đầy đủ quy tắc bảng và kiểm vết trước khi khai.');
  }

  if (v.kiemVetDat !== true) {
    lyDoKhoa1.push('Kiểm vết chưa đạt (kiemVetDat phải là true).');
    goiYKhacPhuc.push('Chạy lại lib/tri-thuc/kiem-vet.js từ bậc 4 xuống bậc 8 số và khắc phục mọi lỗi trích dẫn.');
  }

  if (!mocNgay) {
    lyDoKhoa1.push(`Ngày đăng ký tờ khai "${ngayDangKyToKhai}" không hợp lệ (cần định dạng YYYY-MM-DD).`);
    goiYKhacPhuc.push('Truyền đúng ngày đăng ký tờ khai định dạng YYYY-MM-DD để neo hiệu lực thuế và chính sách.');
  }

  // Chạy kiểm vết thật khi đầu vào có truyền vet
  if (v.vet !== undefined) {
    const vetArr = Array.isArray(v.vet) ? v.vet : [];
    const kv = kiemVet({ vet: vetArr });
    if (!kv || kv.loi || kv.dat !== true || kv.sai > 0) {
      const chiTiet = kv?.loi
        ? kv.loi.join('; ')
        : Object.keys(kv?.goiY || {}).join(', ') || `sai=${kv?.sai}`;
      lyDoKhoa1.push(`Kiểm vết thực tế không đạt (${chiTiet}).`);
      goiYKhacPhuc.push('Bổ sung đủ bước trung gian 4 -> 6 -> 8, câu loại trừ bậc 4 và trích nguyên văn đúng tọa độ trong data/luat-goc/.');
    } else if (vetArr.length > 0 && row) {
      const buocCuoi = String(vetArr[vetArr.length - 1]?.chon || '').trim();
      if (buocCuoi !== `bieu:${maHs}`) {
        lyDoKhoa1.push(`Bước cuối của vết (${buocCuoi || '(trống)'}) không khớp mã HS ${maHs}.`);
        goiYKhacPhuc.push(`Hoàn thiện đường đi kiểm vết tới đúng nút bieu:${maHs}.`);
      }
    }
  }

  // Kiểm đối chiếu nguyên văn từng câu trong chuoiIdCau với kho luật gốc qua chu(idCau)
  const chuoiVao = Array.isArray(v.chuoiIdCau) ? v.chuoiIdCau : [];
  const chuoiIdCau = [];
  const cauSai = [];
  if (v.kiemVetDat === true && chuoiVao.length === 0) {
    lyDoKhoa1.push('Thiếu chuỗi trích dẫn câu luật nguyên văn (chuoiIdCau) theo yêu cầu ADR-0004.');
    goiYKhacPhuc.push('Bổ sung đầy đủ chuoiIdCau từ bậc 4 xuống bậc 8 số khớp kho data/luat-goc/.');
  }
  for (const muc of chuoiVao) {
    const idCau = String(muc?.idCau || '').trim();
    const nguyenVan = typeof muc?.nguyenVan === 'string' ? muc.nguyenVan : '';
    const goc = idCau ? chu(idCau) : null;
    const khop = goc !== null && goc === nguyenVan;
    if (!khop) {
      cauSai.push(idCau || '(trống)');
    }
    chuoiIdCau.push({
      idCau,
      bac: muc?.bac ?? null,
      nguyenVan,
      khopNguyenVan: khop,
    });
  }
  if (cauSai.length > 0) {
    lyDoKhoa1.push(`Có ${cauSai.length} câu trong chuoiIdCau không khớp nguyên văn kho data/luat-goc/: ${cauSai.join(', ')}.`);
    goiYKhacPhuc.push('Chép lại đúng nguyên văn từng câu luật từ data/luat-goc/ theo đúng idCau.');
  }

  // Khi không truyền vet (chỉ dựa vào kiemVetDat=true + chuoiIdCau): buộc chuoiIdCau phải có bậc 4 và bậc 8 đúng mã HS
  if (v.vet === undefined && v.kiemVetDat === true && row && chuoiIdCau.length > 0) {
    const ma4 = maHs.slice(0, 4);
    const coBac4DungMa = chuoiIdCau.some(
      (c) => c.khopNguyenVan && Number(c.bac) === 4 && (c.idCau === `bieu:${ma4}` || c.idCau.startsWith(`bieu:${ma4}#`)),
    );
    const coBac8DungMa = chuoiIdCau.some(
      (c) => c.khopNguyenVan && Number(c.bac) === 8 && (c.idCau === `bieu:${maHs}` || c.idCau.startsWith(`bieu:${maHs}#`)),
    );
    if (!coBac4DungMa) {
      lyDoKhoa1.push(`Thiếu câu trích dẫn bậc 4 thuộc nhóm bieu:${ma4} trong chuoiIdCau khi không truyền vet.`);
      goiYKhacPhuc.push(`Bổ sung câu luật bậc 4 của nhóm bieu:${ma4} hoặc truyền đầy đủ mảng vet.`);
    }
    if (!coBac8DungMa) {
      lyDoKhoa1.push(`Thiếu câu trích dẫn bậc 8 thuộc dòng bieu:${maHs} trong chuoiIdCau khi không truyền vet.`);
      goiYKhacPhuc.push(`Bổ sung câu luật bậc 8 của dòng bieu:${maHs} hoặc truyền đầy đủ mảng vet.`);
    }
  }

  if (v.mayChuBatBuoc?.idCauMayChu && typeof v.mayChuBatBuoc?.nguyenVanMayChu === 'string') {
    const gocMayChu = chu(v.mayChuBatBuoc.idCauMayChu);
    if (gocMayChu !== v.mayChuBatBuoc.nguyenVanMayChu) {
      lyDoKhoa1.push(`Câu trích dẫn máy chủ ${v.mayChuBatBuoc.idCauMayChu} không khớp nguyên văn data/luat-goc/.`);
      goiYKhacPhuc.push('Đối chiếu lại nguyên văn dòng biểu thuế của máy chủ trong data/luat-goc/.');
    }
  }

  const khoa1Dat = lyDoKhoa1.length === 0;

  // ── Khóa 2: Giữ đủ điều kiện quyết định trên ô ECUS <= 200 ký tự ───────────────────────────────────────
  const dieuKienQuyetDinh = (Array.isArray(v.dieuKienQuyetDinh) ? v.dieuKienQuyetDinh : [])
    .map((dk) => sachPhanTramChuoi(String(dk)));
  const kqKhoa2 = kiemDieuKienTrenEcus(moTa200KyTu, dieuKienQuyetDinh);
  const lyDoKhoa2 = [];
  if (kqKhoa2.vuotGioiHan) {
    lyDoKhoa2.push(`Mô tả ECUS dài ${doDaiMoTa} ký tự, vượt giới hạn ${ECUS_MAX_LENGTH} ký tự của hệ thống VNACCS/ECUS.`);
    goiYKhacPhuc.push(`Rút ngắn mô tả hàng hóa từ ${doDaiMoTa} ký tự xuống tối đa ${ECUS_MAX_LENGTH} ký tự mà không cắt mất điều kiện phân loại.`);
  }
  if (kqKhoa2.dieuKienBiRoi.length > 0) {
    lyDoKhoa2.push(`Mô tả ECUS bị rơi điều kiện quyết định phân loại: ${kqKhoa2.dieuKienBiRoi.join(', ')}.`);
    goiYKhacPhuc.push(`Rút phần mô tả râu ria để giữ điều kiện ${kqKhoa2.dieuKienBiRoi.join(' và ')} trong giới hạn ${ECUS_MAX_LENGTH} ký tự.`);
  }

  // Thứ tự ưu tiên khóa: Khóa 1 trước, Khóa 2 sau
  let trangThaiBaoVe;
  if (!khoa1Dat) {
    trangThaiBaoVe = TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT;
  } else if (!kqKhoa2.dat) {
    trangThaiBaoVe = TRANG_THAI_BAO_VE.THIEU_CHU_TREN_ECUS;
  } else {
    trangThaiBaoVe = TRANG_THAI_BAO_VE.SAN_SANG_KHAI;
  }

  const lyDoChan = [...lyDoKhoa1, ...lyDoKhoa2];

  // ── Khóa 3: Hồ sơ KTSTQ lưu 5 năm neo ngày đăng ký tờ khai ─────────────────────────────────────────────
  const ep = row
    ? buildEvidencePack({ maHs: [maHs], moTa: moTa200KyTu || `Hồ sơ bảo vệ tờ khai cho mã ${maHs}` })
    : null;
  const goiCanCuItem = ep?.goiCanCu?.[0] || null;
  const goiCanCuTomTat = tomTatGoiCanCu(ep, goiCanCuItem);

  const thueTaiNgayKhai = dungThueTaiNgayKhai({
    maHs,
    row,
    ngayDangKyToKhai,
    mocNgay,
    goiCanCuItem,
  });

  const soTienLe = Array.isArray(goiCanCuItem?.tienLe?.items) ? goiCanCuItem.tienLe.items.length : 0;
  const soGir = Array.isArray(goiCanCuItem?.gir?.items) ? goiCanCuItem.gir.items.length : 0;
  const canCu = {
    ...canCuPhapLy({
      status: statusPhanLoai,
      topHs: maHsSo.length >= 4 ? maHsSo : null,
      description: moTa200KyTu,
      precedentCount: soTienLe,
      girDeterminations: soGir,
    }),
    hoSo: canCuHoSo({ description: moTa200KyTu }),
    neoThoiDiemThue: cite('5.2'),
    chiTieuMoTaToKhai: citeChiTieu('1.78.1'),
  };

  const hoSoLuu5Nam = dungHoSoLuu5Nam({
    dieuKienQuyetDinh,
    thueTaiNgayKhai,
    row,
    mayChuBatBuoc: v.mayChuBatBuoc || null,
    ranhGioiLoaiTru: v.ranhGioiLoaiTru || null,
    goiCanCuItem,
  });

  const hoSoKtstq = sachPhanTramSau({
    ngayDangKyToKhai,
    chuoiIdCau,
    thueTaiNgayKhai,
    canCuPhapLy: canCu,
    hoSoLuu5Nam,
    goiCanCuTomTat,
    ...(Array.isArray(v.ranhGioiLoaiTru) && v.ranhGioiLoaiTru.length ? { ranhGioiLoaiTru: v.ranhGioiLoaiTru } : {}),
    ...(v.mayChuBatBuoc ? { mayChuBatBuoc: v.mayChuBatBuoc } : {}),
  });

  const payloadBam = {
    phienBan: PHIEN_BAN_S6,
    maHs,
    trangThaiBaoVe,
    trangThaiPhapLy,
    moTa200KyTu,
    dieuKienBiRoi: kqKhoa2.dieuKienBiRoi,
    hoSoKtstq,
  };
  hoSoKtstq.maBamNoiDung = crypto.createHash('sha256').update(jsonChuanSapXep(payloadBam), 'utf8').digest('hex');

  return sachPhanTramSau({
    maHs,
    trangThaiBaoVe,
    trangThaiPhapLy,
    moTa200KyTu,
    doDaiMoTa,
    compliance,
    dieuKienBiRoi: kqKhoa2.dieuKienBiRoi,
    lyDoChan,
    goiYKhacPhuc: [...new Set(goiYKhacPhuc)],
    hoSoKtstq,
    coTrienKhai: CO_TRIEN_KHAI,
    khongDungLlm: true,
  });
}

module.exports = {
  PHIEN_BAN_S6,
  CO_TRIEN_KHAI,
  ECUS_MAX_LENGTH,
  TRANG_THAI_BAO_VE,
  dangBatGoiBaoVeEcus,
  kiemDieuKienTrenEcus,
  dungGoiBaoVeToKhai,
};
