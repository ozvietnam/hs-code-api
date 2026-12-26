'use strict';
/**
 * lib/tri-thuc/trong-so-rui-ro.js — Đơn vị S4: Ma trận trọng số rủi ro hải quan (0 LLM).
 *
 * Hợp đồng kỹ thuật: docs/hop-dong/s4-trong-so-rui-ro-hai-quan.md
 * Mẫu kiểm chứng:    docs/hop-dong/mau/s4-trong-so-rui-ro.json
 *
 * Lớp đầu nối rút-cắm (adapter) thuần tất định: 0 LLM, 0 mạng, 0 Postgres mặc định,
 * gom kết quả 4 lớp rủi ro từ các tài sản đã có trong kho:
 *   - Lớp 1 (Thuế): fta.js, acfta.js, tax-lookup.js, thue-tam-thoi.js, vat-reduction.js
 *   - Lớp 2 (Chính sách KTCN & bản chất NĐ 37/2026): tax-lookup.js, plhq-registry.js
 *   - Lớp 3 (Tiền lệ TB-TCHQ ngược chiều): kiem-truoc-chot.js
 *   - Lớp 4 (Tín hiệu QĐ 2079 bậc C): rui-ro-phan-loai.js
 *
 * Bất biến bắt buộc:
 *   - L3: maChinhGiuNguyen luôn bằng chính xác dauVao.maChinh, không bao giờ tự đổi mã chính.
 *   - L6: nguồn chưa có dữ liệu hoặc chưa đủ dữ kiện để kiểm -> trả CHUA_KIEM, cấm trả KHONG_CO.
 *   - 7a: nhãn QD_2079_BAC_C chỉ nằm trong lop4Qd2079.tinHieuRuiRo, tuyệt đối không vào
 *         canCuPhapLy hay girRulesApplied.
 *   - Q3: mã đỏ chưa chắc có nghĩa vụ (xét dieu_kien), mã sạch chưa chắc hết trách nhiệm (NĐ 37/2026).
 *   - Nội dung sạch: 0 ký tự phần trăm, 0 cờ viết hoa chưa khai.
 */

const { ftaChoXuatXu, FTA_DEFS } = require('../fta');
const { acftaForOrigin, parseAcfta } = require('../acfta');
const { buildTaxLookup } = require('../tax-lookup');
const { vatReductionOf, quyetDinhVatHienThi } = require('../vat-reduction');
const { mfnTemporaryOf } = require('../thue-tam-thoi');
const { dinhDangNgayVnTuIso } = require('../legal-basis');
const {
  tinHieuDanhMuc,
  trangThaiDanhMuc,
  laNhanQd2079,
  NHAN: NHAN_QD2079,
} = require('../rui-ro-phan-loai');
const { tienLeNguoc } = require('../kiem-truoc-chot');
const {
  registryReview,
  hsListings,
  trichSoHieu,
  khoa: khoaVanBan,
} = require('../plhq-registry');
const { giuDongHetHan } = require('../policy-levels');
const { taxData } = require('../data');
const { ngayVN } = require('../cache-ttl-vn');

/** Tên công tắc dự kiến chữ thường theo khế ước S4 (mặc định TẮT). */
const CO_TRIEN_KHAI = 'hs_trong_so_rui_ro_thue';

/** Bảng mã cờ chuẩn hoá theo mục 4 khế ước S4. */
const CO_RUI_RO = Object.freeze({
  RCEP_TOI_UU_HON_ACFTA: 'RCEP_TOI_UU_HON_ACFTA',
  FTA_CAO_HON_MFN: 'FTA_CAO_HON_MFN',
  MFN_BANG_0_SAN: 'MFN_BANG_0_SAN',
  CHENH_LECH_THUE_CAO: 'CHENH_LECH_THUE_CAO',
  NHANH_CO_CBPG: 'NHANH_CO_CBPG',
  CHUYEN_TIEP_HIEU_LUC_THUE: 'CHUYEN_TIEP_HIEU_LUC_THUE',
  CO_DIEU_KIEN_KTCN: 'CO_DIEU_KIEN_KTCN',
  CANH_BAO_BAN_CHAT_HANG_ND37: 'CANH_BAO_BAN_CHAT_HANG_ND37',
  CANH_BAO_TIEN_LE_NGUOC: 'CANH_BAO_TIEN_LE_NGUOC',
  CO_TIN_HIEU_QD_2079: 'CO_TIN_HIEU_QD_2079',
});

const NGUONG_CHENH_LECH_THUE_CAO = 5;
const CUA_SO_CHUYEN_TIEP_NGAY = 15;
const SO_UNG_VIEN_TOI_DA = 5;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const MFN_NGHI_DINH_MAC_DINH = '26/2023/NĐ-CP';

const ANH_XA_PROC_LOAI = Object.freeze({
  attp: ['KIEM_TRA_ATTP'],
  'kiem-dich-thuc-vat': ['KIEM_DICH_THUC_VAT'],
  'kiem-dich-dong-vat': ['KIEM_DICH_DONG_VAT'],
  'gp-nk': ['GIAY_PHEP', 'DANG_KY_LUU_HANH'],
  'giay-phep-nhap-khau': ['GIAY_PHEP', 'DANG_KY_LUU_HANH'],
  'giay-phep-luu-hanh': ['DANG_KY_LUU_HANH', 'GIAY_PHEP'],
  'cam-nhap-khau': ['CAM_NHAP_KHAU'],
  'giai-tri': ['GIAY_PHEP'],
  'phe-lieu': ['GIAY_PHEP', 'KIEM_TRA_CHAT_LUONG'],
  cites: ['GIAY_PHEP'],
  duoc: ['DANG_KY_LUU_HANH', 'GIAY_PHEP', 'KIEM_TRA_CHAT_LUONG'],
  'vat-lieu-xd': ['KIEM_TRA_CHAT_LUONG', 'CONG_BO_HOP_QUY'],
  'giao-thong': ['KIEM_TRA_CHAT_LUONG', 'CONG_BO_HOP_QUY'],
  'chat-luong': ['KIEM_TRA_CHAT_LUONG', 'CONG_BO_HOP_QUY'],
  ktcl: ['KIEM_TRA_CHAT_LUONG', 'CONG_BO_HOP_QUY'],
  'kiem-tra-chat-luong': ['KIEM_TRA_CHAT_LUONG', 'CONG_BO_HOP_QUY'],
  'hop-quy': ['CONG_BO_HOP_QUY'],
});

const CHUONG_RUI_RO_CAO_CS_TRONG = new Set(['30', '36', '93']);
const VB_BIEN_GIOI_HOAC_BAO_CAO = new Set([
  '42/2019/TT-BCT',
  '33/2025/TT-BCT',
  '34/2025/TT-BCT',
  '01/2018/TT-BCT',
  '02/2018/TT-BCT',
]);

const RE_CBPG = /\bcbpg\b|chong\s+ban\s+pha\s+gia|phong\s+ve\s+thuong\s+mai|chong\s+lan\s+tranh/i;
const RE_BIEN_GIOI = /cu\s+dan\s+bien\s+gioi|cua\s+khau\s+phu|loi\s+mo\s+bien\s+gioi|che\s+do\s+bao\s+cao/i;
const RE_QD2079_CAM = /QD_2079|2079\/Q[ĐD]-TCHQ/i;

const LOAI_TAC_DONG_KTCN = new Set([
  'GIAY_PHEP',
  'DANG_KY_LUU_HANH',
  'KIEM_DICH_THUC_VAT',
  'KIEM_DICH_DONG_VAT',
  'KIEM_TRA_CHAT_LUONG',
  'KIEM_TRA_ATTP',
  'CONG_BO_HOP_QUY',
  'CAM_NHAP_KHAU',
  'MAT_MA_DAN_SU',
]);

/**
 * Kiểm tra công tắc bật S4.
 * CHỈ đọc đúng khóa chữ thường `env[CO_TRIEN_KHAI]` và kiểm phân biệt hoa/thường
 * qua `Object.keys(env).includes(CO_TRIEN_KHAI)` để không lọt biến viết hoa trên Windows.
 * Mặc định luôn TẮT (`false`).
 */
function dangBatTrongSoRuiRo(env = process.env) {
  if (!env || typeof env !== 'object') return false;
  if (!Object.keys(env).includes(CO_TRIEN_KHAI)) return false;
  const raw = env[CO_TRIEN_KHAI];
  if (raw === true) return true;
  if (typeof raw !== 'string') return false;
  const norm = raw.trim().toLowerCase();
  return norm === '1' || norm === 'true' || norm === 'on' || norm === 'yes' || norm === 'bat';
}

function laVanBanBienGioiHoacBaoCao(soHieu) {
  const raw = String(soHieu || '').trim();
  if (!raw) return false;
  const k = khoaVanBan(raw);
  return VB_BIEN_GIOI_HOAC_BAO_CAO.has(raw) || VB_BIEN_GIOI_HOAC_BAO_CAO.has(k);
}

function lamSachPhanTram(giaTri) {
  if (typeof giaTri === 'string') {
    if (!giaTri.includes(KY_TU_PHAN_TRAM)) return giaTri;
    return giaTri.split(KY_TU_PHAN_TRAM).join(' phần trăm').replace(/ {2,}/g, ' ');
  }
  if (Array.isArray(giaTri)) {
    return giaTri.map(lamSachPhanTram);
  }
  if (giaTri && typeof giaTri === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(giaTri)) {
      out[k] = lamSachPhanTram(v);
    }
    return out;
  }
  return giaTri;
}

function boDau(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function chuanMa8(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return /^\d{8}$/.test(digits) ? digits : null;
}

function parseSoThue(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const text = String(val ?? '').trim();
  if (!text) return null;
  const m = /^(\d+(?:\.\d+)?)/.exec(text);
  if (!m) return null;
  const num = Number(m[1]);
  return Number.isFinite(num) ? num : null;
}

function parseNgayKhai(ngayKhai, fallbackNow) {
  if (ngayKhai instanceof Date && !Number.isNaN(ngayKhai.getTime())) {
    return ngayKhai;
  }
  const s = String(ngayKhai ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T10:00:00+07:00`);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (s) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (fallbackNow instanceof Date && !Number.isNaN(fallbackNow.getTime())) {
    return fallbackNow;
  }
  if (typeof fallbackNow === 'string' && fallbackNow.trim()) {
    const f = fallbackNow.trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(f)
      ? new Date(`${f}T10:00:00+07:00`)
      : new Date(f);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function soNgayLich(tuYmd, denYmd) {
  const a = Date.parse(`${tuYmd}T00:00:00Z`);
  const b = Date.parse(`${denYmd}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

function congNgayYmd(ymd, soNgay) {
  const ms = Date.parse(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + soNgay * 86400000).toISOString().slice(0, 10);
}

function tachDanhSachUngVien(maChinhSo, rawList) {
  const ds = [];
  const seen = new Set();
  const them = (ma) => {
    const c = chuanMa8(ma);
    if (!c || seen.has(c)) return;
    seen.add(c);
    ds.push(c);
  };
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (ds.length >= SO_UNG_VIEN_TOI_DA) break;
      them(item);
    }
  }
  if (maChinhSo && !seen.has(maChinhSo)) {
    if (ds.length >= SO_UNG_VIEN_TOI_DA) ds.pop();
    ds.unshift(maChinhSo);
  }
  return ds;
}

function chonRcepTheoXuatXu(ftaList, xuatXu) {
  if (!Array.isArray(ftaList)) return null;
  const nhomKhop = ftaList.filter((f) => {
    if (!f || !String(f.fta || '').startsWith('rcep')) return false;
    const def = FTA_DEFS[f.fta];
    return Array.isArray(def?.thanhVien) && def.thanhVien.includes(xuatXu);
  });
  if (!nhomKhop.length) return null;
  const hopLe = nhomKhop.find((f) => f.eligible === true && typeof f.rate === 'number');
  return hopLe || nhomKhop[0];
}

function phanTichCbpgMotMa(hs, row, lookup, listings) {
  const csText = String(row?.cs || '').trim();
  const csFold = boDau(csText);
  const quyetDinh = new Set();
  const chiTiet = [];

  for (const item of listings || []) {
    if (!item || item.active === false) continue;
    if (item.loaiTacDong === 'PHONG_VE_THUONG_MAI') {
      if (item.soHieu) quyetDinh.add(item.soHieu);
      chiTiet.push({
        maHs: hs,
        soHieu: item.soHieu || null,
        mucRuiRo: item.mucRuiRo || 'CAO',
        dieuKien: item.dieuKien || null,
        nguon: 'plhq-hs-index',
      });
    }
  }

  for (const d of lookup?.warnings?.legalDocs || []) {
    const textDoc = boDau(`${d?.section || ''} ${d?.titleVi || ''} ${d?.code || ''}`);
    if (RE_CBPG.test(textDoc) && d?.code) {
      quyetDinh.add(d.code);
    }
  }

  let coTrongCs = false;
  if (csFold && RE_CBPG.test(csFold)) {
    coTrongCs = true;
    for (const seg of csText.split(';')) {
      if (!RE_CBPG.test(boDau(seg))) continue;
      for (const c of trichSoHieu(seg)) {
        quyetDinh.add(c.raw);
      }
      if (!chiTiet.length) {
        chiTiet.push({
          maHs: hs,
          soHieu: trichSoHieu(seg)[0]?.raw || null,
          mucRuiRo: 'CAO',
          dieuKien: seg.trim(),
          nguon: 'tax.cs',
        });
      }
    }
  }

  return {
    coCbpg: quyetDinh.size > 0 || coTrongCs,
    quyetDinh: [...quyetDinh],
    chiTiet,
  };
}

function phanTichThueMotMa(hs, {
  xuatXu,
  thoiDiemKhai,
  ngayKhaiVn,
  coCO,
  thongTinHang,
  deps,
}) {
  const row = taxData[hs] || null;
  const lookup = row
    ? deps.buildTaxLookupFn(hs, {
      origin: xuatXu,
      name: thongTinHang?.tenHang || null,
      purpose: thongTinHang?.moTa || null,
    })
    : null;
  const ftaRaw = deps.ftaChoXuatXuFn(hs, xuatXu, { now: thoiDiemKhai });
  const listings = giuDongHetHan(deps.hsListingsFn(hs, { asOf: ngayKhaiVn }), row?.cs);

  const mfnNen = parseSoThue(row?.mfn ?? lookup?.taxNkPreferential ?? ftaRaw?.mfn);
  const tamRes = deps.mfnTemporaryOfFn(hs, {
    baseRate: row?.mfn ?? null,
    now: thoiDiemKhai,
  });

  let mfnApDung = mfnNen;
  let mfnTamThoi = null;
  if (tamRes?.mfnTemporary) {
    const rateTam = parseSoThue(tamRes.mfnTemporary.rate);
    if (rateTam !== null) mfnApDung = rateTam;
    mfnTamThoi = {
      dangApDung: true,
      trangThai: 'DANG_AP_DUNG',
      thueSuat: rateTam,
      thueNen: mfnNen,
      tuNgay: tamRes.mfnTemporary.from || null,
      denNgay: tamRes.mfnTemporary.to || null,
      hieuLucDen: tamRes.mfnTemporary.validUntil || null,
      soNgayConLai: Number.isFinite(tamRes.mfnTemporary.daysLeft)
        ? tamRes.mfnTemporary.daysLeft
        : null,
      canCuPhapLy: Array.isArray(tamRes.mfnTemporary.legalBasis)
        ? tamRes.mfnTemporary.legalBasis
        : [],
    };
  } else if (tamRes?.mfnTemporaryNote) {
    mfnTamThoi = {
      dangApDung: false,
      trangThai: tamRes.mfnTemporaryNote.status || 'HET_HAN',
      thueSuat: null,
      thueNen: mfnNen,
      tuNgay: null,
      denNgay: null,
      hieuLucDen: tamRes.mfnTemporaryNote.lastPeriodTo || null,
      soNgayConLai: tamRes.mfnTemporaryNote.lastPeriodTo
        ? soNgayLich(ngayKhaiVn, tamRes.mfnTemporaryNote.lastPeriodTo)
        : null,
      canCuPhapLy: [],
    };
  }

  const parsedAcfta = parseAcfta(row?.acfta);
  const laThanhVienAcfta = Array.isArray(FTA_DEFS.acfta?.thanhVien)
    && FTA_DEFS.acfta.thanhVien.includes(xuatXu);
  const acftaHelper = deps.acftaForOriginFn(
    row?.acfta,
    xuatXu,
    mfnApDung !== null ? String(mfnApDung) : row?.mfn,
  );
  const acftaFromFta = (ftaRaw?.ftaList || []).find((f) => f.fta === 'acfta') || null;
  const acftaEligible = acftaFromFta
    ? acftaFromFta.eligible
    : (acftaHelper ? acftaHelper.eligible : null);
  const acftaRate = acftaFromFta && typeof acftaFromFta.rate === 'number'
    ? acftaFromFta.rate
    : (acftaHelper && typeof acftaHelper.rate === 'number' ? acftaHelper.rate : null);
  const acftaLoaiTruXuatXu = Boolean(
    laThanhVienAcfta
    && (
      parsedAcfta?.excludedCountries?.includes(xuatXu)
      || (acftaEligible === false && parsedAcfta?.available === true)
    ),
  );
  const acftaCaoHonMfn = Boolean(
    laThanhVienAcfta
    && (
      acftaHelper?.higherThanMfn
      || (acftaEligible === true && acftaRate !== null && mfnApDung !== null && acftaRate > mfnApDung)
    ),
  );

  const acfta = {
    raw: row?.acfta ?? null,
    origin: xuatXu,
    laThanhVien: laThanhVienAcfta,
    eligible: acftaEligible,
    rate: acftaRate,
    loaiTruXuatXu: acftaLoaiTruXuatXu,
    caoHonMfn: acftaCaoHonMfn,
    co: 'E',
    canCu: acftaFromFta?.canCu?.vanBan || FTA_DEFS.acfta.nd,
  };

  const rcepEntry = chonRcepTheoXuatXu(ftaRaw?.ftaList || [], xuatXu);
  const rcep = rcepEntry
    ? {
      fta: rcepEntry.fta,
      tenVi: rcepEntry.tenVi,
      co: rcepEntry.co,
      eligible: rcepEntry.eligible,
      rate: typeof rcepEntry.rate === 'number' ? rcepEntry.rate : null,
      needsReview: Boolean(rcepEntry.needsReview),
      ...(rcepEntry.needsReview ? { noteVi: rcepEntry.noteVi } : {}),
      canCu: rcepEntry.canCu?.vanBan || FTA_DEFS[rcepEntry.fta]?.nd || null,
    }
    : null;

  const totNhatEntry = ftaRaw?.totNhat || null;
  const ftaTotNhatCaoHonMfn = Boolean(
    totNhatEntry && mfnApDung !== null && totNhatEntry.rate > mfnApDung,
  );
  const ftaTotNhat = totNhatEntry
    ? {
      fta: totNhatEntry.fta,
      tenVi: totNhatEntry.tenVi,
      co: totNhatEntry.co,
      rate: totNhatEntry.rate,
      caoHonMfn: ftaTotNhatCaoHonMfn,
      needsReview: Boolean(totNhatEntry.needsReview),
      ...(totNhatEntry.needsReview ? { noteVi: totNhatEntry.noteVi } : {}),
      canCu: totNhatEntry.canCu?.vanBan || FTA_DEFS[totNhatEntry.fta]?.nd || null,
    }
    : null;

  const coFtaCaoHonMfn = Boolean(acftaCaoHonMfn || ftaTotNhatCaoHonMfn);

  const rcepToiUuHonAcfta = Boolean(
    laThanhVienAcfta
    && acfta.eligible === false
    && rcep
    && rcep.eligible === true
    && rcep.rate !== null
    && mfnApDung !== null
    && rcep.rate < mfnApDung,
  );

  const mfnBang0San = Boolean(
    laThanhVienAcfta
    && mfnNen === 0
    && mfnApDung === 0
    && acfta.eligible === false,
  );

  // Thuế nhập khẩu thực áp cho mã này theo tình trạng C/O
  let thueThucAp = mfnApDung;
  if (coCO === true && ftaTotNhat && typeof ftaTotNhat.rate === 'number') {
    if (mfnApDung === null || ftaTotNhat.rate < mfnApDung) {
      thueThucAp = ftaTotNhat.rate;
    }
  }

  const vatRaw = row ? deps.vatReductionOfFn(row, thoiDiemKhai) : null;
  const vatApDungSo = parseSoThue(vatRaw?.rate);
  const vat = {
    rate: vatRaw?.rate ?? (row ? quyetDinhVatHienThi(row, thoiDiemKhai).taxVat : null),
    thueSuatSo: vatApDungSo,
    alternateRate: vatRaw?.alternateRate ?? null,
    reduced: vatRaw?.reduced ?? null,
    eligible: vatRaw?.eligible ?? null,
    validUntil: vatRaw?.validUntil ?? null,
    legalBasis: vatRaw?.legalBasis ?? null,
  };

  const cbpg = phanTichCbpgMotMa(hs, row, lookup, listings);

  return {
    hs,
    timThay: Boolean(row),
    row,
    lookup,
    listings,
    mfn: mfnApDung,
    mfnNen,
    mfnTamThoi,
    acfta,
    rcep,
    ftaTotNhat,
    thueThucAp,
    coFtaCaoHonMfn,
    rcepToiUuHonAcfta,
    mfnBang0San,
    vat,
    cbpg,
  };
}

function tinhKichBanChuyenTiep(chinh, ngayKhaiVn, deps) {
  const cacMoc = [];
  if (chinh.mfnTamThoi?.hieuLucDen) {
    const soNgay = soNgayLich(ngayKhaiVn, chinh.mfnTamThoi.hieuLucDen);
    const hetHan = chinh.mfnTamThoi.trangThai === 'HET_HAN';
    if (hetHan || (soNgay !== null && soNgay <= CUA_SO_CHUYEN_TIEP_NGAY)) {
      cacMoc.push({ loai: 'MFN_TAM_THOI', moc: chinh.mfnTamThoi.hieuLucDen, soNgay });
    }
  }
  // Dòng biểu nhiều mức (eligible null) không đổi mức ở mốc, hoặc không có mức bằng số để so ("*"): không gắn cờ.
  if (chinh.vat?.validUntil && chinh.vat.eligible !== null) {
    const soNgay = soNgayLich(ngayKhaiVn, chinh.vat.validUntil);
    if (soNgay !== null && soNgay <= CUA_SO_CHUYEN_TIEP_NGAY) {
      cacMoc.push({ loai: 'GIAM_VAT', moc: chinh.vat.validUntil, soNgay });
    }
  }

  if (!cacMoc.length) {
    return {
      coNhayCam: false,
      mocChuyenTiep: null,
      soNgayDenMoc: null,
      nguonAnhHuong: [],
      truocChuyenTiep: null,
      sauChuyenTiep: null,
    };
  }

  cacMoc.sort((a, b) => a.moc.localeCompare(b.moc));
  const mocChinh = cacMoc[0].moc;
  const ngaySauMoc = congNgayYmd(mocChinh, 1);

  const tinhTaiNgay = (ymd) => {
    const d = new Date(`${ymd}T10:00:00+07:00`);
    const mfnRes = deps.mfnTemporaryOfFn(chinh.hs, {
      baseRate: chinh.row?.mfn ?? null,
      now: d,
    });
    const vatRes = chinh.row ? deps.vatReductionOfFn(chinh.row, d) : null;
    const mfnRate = mfnRes?.mfnTemporary
      ? parseSoThue(mfnRes.mfnTemporary.rate)
      : chinh.mfnNen;
    return {
      ngay: ymd,
      mfnApDung: mfnRate,
      trangThaiMfnTamThoi: mfnRes?.mfnTemporary
        ? 'DANG_AP_DUNG'
        : (mfnRes?.mfnTemporaryNote?.status || null),
      canCuMfn: mfnRes?.mfnTemporary?.legalBasis || [],
      vatApDung: parseSoThue(vatRes?.rate),
      vatRateRaw: vatRes?.rate ?? null,
      vatDuocGiam: vatRes?.reduced === true,
      canCuVat: vatRes?.legalBasis || null,
    };
  };

  return {
    coNhayCam: true,
    mocChuyenTiep: mocChinh,
    soNgayDenMoc: soNgayLich(ngayKhaiVn, mocChinh),
    nguonAnhHuong: [...new Set(cacMoc.map((x) => x.loai))],
    truocChuyenTiep: tinhTaiNgay(mocChinh),
    sauChuyenTiep: ngaySauMoc ? tinhTaiNgay(ngaySauMoc) : null,
  };
}

function danhGiaDieuKienKtcn(item, thongTinHang) {
  const dieuKien = String(item.dieuKien || '').trim();
  const moTa = String(item.moTa || '').trim();
  const gopDieuKien = boDau(`${dieuKien} ${moTa}`);
  const thuocTinh = thongTinHang?.thuocTinh && typeof thongTinHang.thuocTinh === 'object'
    ? thongTinHang.thuocTinh
    : {};
  const hangFold = boDau(`${thongTinHang?.tenHang || ''} ${thongTinHang?.moTa || ''}`);
  const soHieu = String(item.soHieu || '');

  // Nhóm 1: Điều kiện máy in lĩnh vực in (22/2018/TT-BTTTT & 11/2024/TT-BTTTT)
  const laDieuKienMayIn = (
    soHieu === '22/2018/TT-BTTTT'
    || soHieu === '11/2024/TT-BTTTT'
    || (/da\s+mau/.test(gopDieuKien) && /60\s*to/.test(gopDieuKien))
  );
  if (laDieuKienMayIn) {
    let inDaMau = typeof thuocTinh.inDaMau === 'boolean' ? thuocTinh.inDaMau : null;
    if (inDaMau === null && hangFold) {
      if (/\bdon\s+sac\b|\bmot\s+mau\b|\b1\s+mau\b|\bmonochrome\b/.test(hangFold)
        && !/\bda\s+mau\b|\bnhieu\s+mau\b/.test(hangFold)) {
        inDaMau = false;
      } else if (/\bda\s+mau\b|\bnhieu\s+mau\b|\b4\s+mau\b|\bcmyk\b|\bfull\s+color\b/.test(hangFold)) {
        inDaMau = true;
      }
    }
    const tocDoRaw = thuocTinh.tocDoA4MoiPhut;
    const tocDo = tocDoRaw !== null && tocDoRaw !== undefined && tocDoRaw !== '' && Number.isFinite(Number(tocDoRaw))
      ? Number(tocDoRaw)
      : null;
    const khoLonHonA3 = typeof thuocTinh.khoInLonHonA3 === 'boolean'
      ? thuocTinh.khoInLonHonA3
      : null;

    if (khoLonHonA3 === true) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_NGHIA_VU',
        lyDo: 'Hàng có khổ in lớn hơn A3 nên chạm ngưỡng áp dụng giấy phép lĩnh vực in.',
      };
    }
    if (inDaMau === false) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_DIEU_KIEN_MIEN',
        lyDo: 'Hàng là máy in đơn sắc (không phải đa màu vượt 60 tờ A4 mỗi phút); không chạm ngưỡng cấp phép theo điều kiện văn bản, lưu chứng từ kỹ thuật phục vụ thông quan và KTSTQ.',
      };
    }
    if (tocDo !== null && tocDo <= 60 && khoLonHonA3 === false) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_DIEU_KIEN_MIEN',
        lyDo: 'Tốc độ in không vượt 60 tờ A4 mỗi phút và đã xác nhận khổ in không vượt A3; lưu chứng từ kỹ thuật để đối chiếu miễn giấy phép.',
      };
    }
    if (inDaMau === true && tocDo !== null && tocDo > 60) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_NGHIA_VU',
        lyDo: 'Máy in đa màu tốc độ vượt 60 tờ A4 mỗi phút, thuộc diện phải làm thủ tục giấy phép lĩnh vực in.',
      };
    }
    return {
      coDieuKien: true,
      trangThaiApDung: 'CHUA_KIEM',
      lyDo: 'Chưa đủ thông số màu in, tốc độ A4 mỗi phút hoặc khổ in để xác định ngưỡng giấy phép lĩnh vực in.',
    };
  }

  // Nhóm 2: Chỉ áp dụng cho hàng đã qua sử dụng (QSD)
  if (/\bqsd\b|da\s+qua\s+su\s+dung|qua\s+su\s+dung/.test(gopDieuKien)) {
    if (thuocTinh.hangDaQuaSuDung === false) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_DIEU_KIEN_MIEN',
        lyDo: 'Quy định chỉ áp dụng cho hàng đã qua sử dụng; hàng khai báo là hàng mới.',
      };
    }
    if (thuocTinh.hangDaQuaSuDung === true) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_NGHIA_VU',
        lyDo: 'Hàng đã qua sử dụng thuộc phạm vi áp dụng của văn bản quản lý.',
      };
    }
    return {
      coDieuKien: true,
      trangThaiApDung: 'CHUA_KIEM',
      lyDo: 'Cần xác nhận tình trạng hàng mới hay đã qua sử dụng để đối chiếu điều kiện áp dụng.',
    };
  }

  // Nhóm 3: Điều kiện chỉ áp dụng cho thiết bị y tế
  if (/^\s*thiet\s+bi\s+y\s+te\b/.test(boDau(dieuKien))) {
    if (thuocTinh.laThietBiYTe === false) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_DIEU_KIEN_MIEN',
        lyDo: 'Danh mục chỉ áp cho thiết bị y tế; hàng không phải thiết bị y tế, lưu hồ sơ kỹ thuật đối chiếu.',
      };
    }
    if (thuocTinh.laThietBiYTe === true || /\by\s*te\b|\bkinh\s+thuoc\b|\bphau\s+thuat\b|\bnha\s+khoa\b|\bchan\s+doan\b/.test(hangFold)) {
      return {
        coDieuKien: true,
        trangThaiApDung: 'CO_NGHIA_VU',
        lyDo: 'Hàng là thiết bị y tế thuộc diện quản lý theo danh mục.',
      };
    }
    return {
      coDieuKien: true,
      trangThaiApDung: 'CHUA_KIEM',
      lyDo: 'Cần xác nhận hàng có dùng làm thiết bị y tế hay không theo điều kiện văn bản.',
    };
  }

  // Nhóm 4: Các điều kiện giới hạn khác nêu tường minh "chỉ áp dụng / chỉ cấp / không bao gồm"
  const coDieuKienGioiHan = Boolean(
    dieuKien && /\bchi\s+(?:ap\s+dung|cap|cam|gom|bao\s+gom)\b|khong\s+bao\s+gom|tru\s+truong\s+hop/.test(boDau(dieuKien)),
  );
  if (coDieuKienGioiHan) {
    return {
      coDieuKien: true,
      trangThaiApDung: 'CO_NGHIA_VU',
      lyDo: 'Văn bản có điều kiện phạm vi cụ thể, cần chuyên viên đối chiếu chứng từ kỹ thuật.',
    };
  }

  return {
    coDieuKien: false,
    trangThaiApDung: 'CO_NGHIA_VU',
    lyDo: null,
  };
}

function laCsChiThuongMaiBienGioi(csText) {
  const text = String(csText || '').trim();
  if (!text) return true;
  const segs = text.split(';').map((s) => s.trim()).filter(Boolean);
  if (!segs.length) return true;
  return segs.every((seg) => {
    const fold = boDau(seg);
    if (RE_CBPG.test(fold)) return true; // CBPG đã xử lý riêng ở Lớp 1
    if (RE_BIEN_GIOI.test(fold)) return true;
    const cites = trichSoHieu(seg);
    return cites.length > 0 && cites.every((c) => VB_BIEN_GIOI_HOAC_BAO_CAO.has(c.raw) || VB_BIEN_GIOI_HOAC_BAO_CAO.has(c.khoa));
  });
}

function phanTichLop2ChinhSach(chinh, { ngayKhaiVn, thongTinHang, deps }) {
  if (!chinh.timThay || !chinh.row) {
    return {
      lop2ChinhSach: {
        nghiaVuKTCN: [],
        trangThaiKTCN: 'CHUA_KIEM',
        canhBaoBanChat: [],
        vanBanHetHieuLuc: [],
        trangThaiDuLieuCs: 'CHUA_CO_DU_LIEU',
      },
      coPhatSinh: [],
      canCuChinhSach: [],
    };
  }

  const csText = String(chinh.row.cs || '').trim();
  const lookup = chinh.lookup;
  const regReview = csText ? deps.registryReviewFn(csText) : null;
  const listings = chinh.listings || [];
  const kdtvBoQua = lookup?.warnings?.kdtvSoatBang?.thuocDien === false;

  // 1. Gom văn bản hết hiệu lực / tạm ngưng
  const hetHieuLucMap = new Map();
  for (const c of regReview?.citations || []) {
    if (!c.found) continue;
    if (c.tinhTrang !== 'HET_HIEU_LUC' && c.tinhTrang !== 'TAM_NGUNG_HIEU_LUC') continue;
    if (c.hetHieuLucTu && ngayKhaiVn < c.hetHieuLucTu) continue;
    hetHieuLucMap.set(khoaVanBan(c.soHieu), {
      soHieu: c.soHieu,
      tinhTrang: c.tinhTrang,
      hetHieuLucTu: c.hetHieuLucTu || null,
      biThayTheBoi: [...(c.biThayTheBoi || []), ...(c.biBaiBoBoi || [])],
      nguon: 'oz-wiki-plhq',
    });
  }
  for (const item of lookup?.policyBasisReview?.items || []) {
    if (!['REPLACED', 'EXPIRED', 'SUSPENDED', 'LIKELY_REPLACED'].includes(item.relation)) continue;
    const ma = trichSoHieu(item.labelVi || item.id)[0]?.raw || item.id;
    const k = khoaVanBan(ma);
    if (!hetHieuLucMap.has(k)) {
      hetHieuLucMap.set(k, {
        soHieu: ma,
        tinhTrang: item.relation,
        hetHieuLucTu: item.effectiveFrom || null,
        biThayTheBoi: (item.replacedBy || []).map((r) => r.code).filter(Boolean),
        nguon: item.source || 'policy-regime',
      });
    }
  }
  const vanBanHetHieuLuc = [...hetHieuLucMap.values()];

  // 2. Gom nghĩa vụ KTCN từ hsListings (ưu tiên vì có nguyên văn dieuKien), policyProcedures và cột cs
  const nghiaVuByKey = new Map();
  const soHieuCoListing = new Set();

  for (const l of listings) {
    if (!l || l.active === false) continue;
    if (l.loaiTacDong === 'PHONG_VE_THUONG_MAI') continue;
    if (kdtvBoQua && String(l.loaiTacDong || '').startsWith('KIEM_DICH')) continue;

    const laMayIn2024 = l.soHieu === '11/2024/TT-BTTTT';
    if (!LOAI_TAC_DONG_KTCN.has(l.loaiTacDong) && !laMayIn2024) continue;
    if (l.match?.level && l.match.level !== 'HS8' && !LOAI_TAC_DONG_KTCN.has(l.loaiTacDong)) continue;

    // Ưu tiên dòng khớp đúng 8 số cho cùng văn bản + loại tác động
    const key = `${l.soHieu}|${l.loaiTacDong}`;
    const daCo = nghiaVuByKey.get(key);
    if (daCo && daCo._cap === 'HS8' && l.match?.level !== 'HS8') continue;

    const dg = danhGiaDieuKienKtcn(l, thongTinHang);
    soHieuCoListing.add(khoaVanBan(l.soHieu));
    nghiaVuByKey.set(key, {
      loai: l.loaiTacDong,
      soHieu: l.soHieu,
      ten: l.ten || null,
      coQuan: l.coQuan || null,
      mucRuiRo: l.mucRuiRo || null,
      dieuKien: l.dieuKien || null,
      coDieuKien: dg.coDieuKien,
      trangThaiApDung: dg.trangThaiApDung,
      lyDoDanhGia: dg.lyDo,
      nguon: 'oz-wiki-plhq',
      _cap: l.match?.level || 'HS8',
    });
  }

  // Bổ sung thủ tục KTCN đã chuẩn hoá từ policyProcedures khi mã có căn cứ BLOCKING thật
  const csTrongHoacBienGioi = laCsChiThuongMaiBienGioi(csText);
  const vanBanKtcnHopLe = (lookup?.vanBanQuanLy || []).filter(
    (vb) => vb && !laVanBanBienGioiHoacBaoCao(vb) && !RE_QD2079_CAM.test(String(vb)),
  );
  if (!csTrongHoacBienGioi || lookup?.policyLevel === 'BLOCKING') {
    for (const proc of lookup?.policyProcedures || []) {
      if (!proc?.code) continue;
      const dsLoaiTrung = ANH_XA_PROC_LOAI[proc.code] || [];
      const daCoLoai = [...nghiaVuByKey.values()].some((nv) => (
        nv.loai === proc.code || dsLoaiTrung.includes(nv.loai)
      ));
      if (daCoLoai) continue;
      const procCites = trichSoHieu(proc.matchedRaw || '');
      if (procCites.length > 0 && procCites.every((c) => soHieuCoListing.has(c.khoa))) continue;
      nghiaVuByKey.set(`proc|${proc.code}`, {
        loai: proc.code,
        soHieu: procCites[0]?.raw || vanBanKtcnHopLe[0] || null,
        ten: proc.label || proc.code,
        coQuan: proc.ministry || null,
        mucRuiRo: proc.severity || null,
        dieuKien: null,
        coDieuKien: false,
        trangThaiApDung: 'CO_NGHIA_VU',
        lyDoDanhGia: null,
        nguon: 'policy-procedures',
        _cap: 'HS8',
      });
    }
  }

  // Bổ sung các dòng BLOCKING từ cột cs nếu văn bản đó chưa có trong hsListings
  for (const line of lookup?.policyLines || []) {
    if (!line || line.source === 'oz-wiki-plhq' || line.source === 'name') continue;
    if (line.level !== 'BLOCKING') continue;
    if (RE_CBPG.test(boDau(line.text))) continue;
    const cites = trichSoHieu(line.text);
    const daPhuBoiListing = cites.length > 0 && cites.every((c) => soHieuCoListing.has(c.khoa));
    if (daPhuBoiListing) continue;
    const soHieu = cites[0]?.raw || null;
    const dg = danhGiaDieuKienKtcn({ soHieu, dieuKien: line.text, moTa: '' }, thongTinHang);
    nghiaVuByKey.set(`cs|${soHieu || line.text.slice(0, 40)}`, {
      loai: line.rule || 'KTCN_CS',
      soHieu,
      ten: line.text,
      coQuan: null,
      mucRuiRo: null,
      dieuKien: line.text,
      coDieuKien: dg.coDieuKien,
      trangThaiApDung: dg.trangThaiApDung,
      lyDoDanhGia: dg.lyDo,
      nguon: 'tax.cs',
      _cap: 'HS8',
    });
  }

  const nghiaVuKTCN = [...nghiaVuByKey.values()].map(({ _cap, ...rest }) => rest);
  const coDieuKienKtcn = nghiaVuKTCN.some((nv) => nv.coDieuKien);

  // 3. Cảnh báo bản chất hàng khi mã sạch theo cột cs (Quy tắc Q3 & NĐ 37/2026/NĐ-CP)
  const coNghiaVuChan = nghiaVuKTCN.some((nv) => nv.trangThaiApDung === 'CO_NGHIA_VU');
  const coNghiaVuMien = nghiaVuKTCN.some((nv) => nv.trangThaiApDung === 'CO_DIEU_KIEN_MIEN');
  const coNghiaVuChuaKiem = nghiaVuKTCN.some((nv) => nv.trangThaiApDung === 'CHUA_KIEM');

  const maSachTheoCs = csTrongHoacBienGioi;

  const canhBaoBanChat = [];
  if (maSachTheoCs) {
    const thuocTinh = thongTinHang?.thuocTinh && typeof thongTinHang.thuocTinh === 'object'
      ? thongTinHang.thuocTinh
      : {};
    const hangFold = boDau(`${thongTinHang?.tenHang || ''} ${thongTinHang?.moTa || ''}`);
    const chuong = chinh.hs.slice(0, 2);

    if (thuocTinh.laHangNhayCamNd37 === true) {
      canhBaoBanChat.push({
        loai: 'ND_37_2026_BAN_CHAT',
        canCu: '37/2026/NĐ-CP',
        noiDung: 'Cột chính sách theo mã chưa ghi nghĩa vụ chặn, nhưng thuộc tính hàng báo thuộc diện rủi ro theo NĐ 37/2026/NĐ-CP — không kết luận hết trách nhiệm, đối chiếu thông tư chuyên ngành của bộ quản lý.',
      });
    }
    if (thuocTinh.laTienChatHoaChat === true || lookup?.nghiaVuChat) {
      canhBaoBanChat.push({
        loai: 'TIEN_CHAT_HOA_CHAT',
        canCu: '113/2017/NĐ-CP',
        noiDung: lookup?.nghiaVuChat
          ? `Nghĩa vụ quản lý theo chất (${lookup.nghiaVuChat.nghiaVuChat?.tenChat || 'tiền chất'}) theo NĐ 113/2017/NĐ-CP — không kết luận hết trách nhiệm chỉ vì mã HS trống cột chính sách.`
          : 'Thuộc tính hàng báo là hóa chất tiền chất theo NĐ 113/2017/NĐ-CP — bắt buộc kiểm giấy phép tiền chất trước khi nhập.',
      });
    }
    if (thuocTinh.laHangHaiCongDung === true) {
      canhBaoBanChat.push({
        loai: 'HANG_HAI_CONG_DUNG',
        canCu: '37/2026/NĐ-CP',
        noiDung: 'Hàng có tính chất hai công dụng hoặc kiểm soát đặc biệt — không kết luận hết trách nhiệm khi cột chính sách trống.',
      });
    }
    if (thuocTinh.laThietBiYTe === true) {
      canhBaoBanChat.push({
        loai: 'THIET_BI_Y_TE_BAN_CHAT',
        canCu: '37/2026/NĐ-CP',
        noiDung: 'Hàng mang bản chất thiết bị y tế — đối chiếu phân loại và công bố theo quy định Bộ Y tế và NĐ 37/2026/NĐ-CP.',
      });
    }
    if (Array.isArray(lookup?.policyByName) && lookup.policyByName.length > 0) {
      for (const m of lookup.policyByName) {
        canhBaoBanChat.push({
          loai: 'KHOP_THEO_TEN_BAN_CHAT',
          canCu: m.soHieu || '37/2026/NĐ-CP',
          noiDung: `Mã sạch theo cột chính sách nhưng tên/công dụng khớp văn bản quản lý ${m.soHieu} (${m.canCu || m.cumTu}) — không kết luận hết trách nhiệm, chuyên viên đối chiếu bản chất hàng.`,
        });
      }
    }
    if (CHUONG_RUI_RO_CAO_CS_TRONG.has(chuong) && !csText) {
      canhBaoBanChat.push({
        loai: 'CHUONG_RUI_RO_CAO_CS_TRONG',
        canCu: '37/2026/NĐ-CP',
        noiDung: `Mã thuộc chương ${chuong} (nhóm dược phẩm/vật liệu nổ/vũ khí) nhưng cột chính sách trống — không kết luận hết trách nhiệm, bắt buộc đối chiếu văn bản quản lý chuyên ngành.`,
      });
    }
    if (hangFold && !canhBaoBanChat.length) {
      const khopTuKhoa = /\btien\s+chat\b|\bhoa\s+chat\s+han\s+che\b|\bchat\s+no\b|\bmat\s+ma\s+dan\s+su\b|\bhang\s+hai\s+cong\s+dung\b|\bhai\s+cong\s+dung\b|\bthiet\s+bi\s+y\s+te\b|\bphong\s+xa\b|\bchat\s+thai\s+nguy\s+hai\b|\bduoc\s+pham\b|\bvac\s*xin\b|\binsulin\b/.exec(hangFold);
      if (khopTuKhoa) {
        canhBaoBanChat.push({
          loai: 'TU_KHOA_BAN_CHAT_ND37',
          canCu: '37/2026/NĐ-CP',
          noiDung: `Mô tả hàng mang tín hiệu bản chất nhạy cảm ("${khopTuKhoa[0]}") dù cột chính sách theo mã trống — không kết luận hết trách nhiệm, bắt buộc rà lại danh mục rủi ro theo NĐ 37/2026/NĐ-CP.`,
        });
      }
    }
  }

  // 4. Xác định trangThaiKTCN tuân thủ Luật L6 (không khởi tạo mặc định KHONG_CO)
  const coThongTinHang = Boolean(
    thongTinHang
    && (String(thongTinHang.tenHang || '').trim() || String(thongTinHang.moTa || '').trim()),
  );
  let trangThaiKTCN = 'CHUA_KIEM';
  if (coNghiaVuChan) {
    trangThaiKTCN = 'CO_NGHIA_VU';
  } else if (coNghiaVuChuaKiem) {
    trangThaiKTCN = 'CHUA_KIEM';
  } else if (coNghiaVuMien) {
    trangThaiKTCN = 'CO_DIEU_KIEN_MIEN';
  } else if (canhBaoBanChat.length > 0) {
    trangThaiKTCN = 'CHUA_KIEM';
  } else if (lookup?.policyStatus === 'NOT_RECORDED') {
    trangThaiKTCN = 'CHUA_KIEM';
  } else if (coThongTinHang && lookup?.policyStatus === 'RECORDED') {
    trangThaiKTCN = 'KHONG_CO';
  }

  const coPhatSinh = [];
  if (coDieuKienKtcn) coPhatSinh.push(CO_RUI_RO.CO_DIEU_KIEN_KTCN);
  if (canhBaoBanChat.length > 0) coPhatSinh.push(CO_RUI_RO.CANH_BAO_BAN_CHAT_HANG_ND37);

  // Căn cứ chính sách đã đối chiếu (lọc bỏ QĐ 2079 và thông tư biên giới/báo cáo)
  const canCuSet = new Set();
  for (const nv of nghiaVuKTCN) {
    if (nv.soHieu && !RE_QD2079_CAM.test(nv.soHieu) && !laVanBanBienGioiHoacBaoCao(nv.soHieu)) {
      canCuSet.add(nv.soHieu);
    }
  }
  for (const c of regReview?.citations || []) {
    if (c.found && c.soHieu && !RE_QD2079_CAM.test(c.soHieu) && !laVanBanBienGioiHoacBaoCao(c.soHieu)) {
      canCuSet.add(c.soHieu);
    }
  }

  return {
    lop2ChinhSach: {
      nghiaVuKTCN,
      trangThaiKTCN,
      canhBaoBanChat,
      vanBanHetHieuLuc,
      trangThaiDuLieuCs: lookup?.policyStatus || (csText ? 'RECORDED' : 'NOT_RECORDED'),
    },
    coPhatSinh,
    canCuChinhSach: [...canCuSet],
  };
}

function phanTichLop3TienLe(maChinhSo, danhSachUngVien, thongTinHang, deps) {
  const coMoTa = Boolean(
    thongTinHang
    && (String(thongTinHang.tenHang || '').trim() || String(thongTinHang.moTa || '').trim()),
  );
  if (!maChinhSo || !coMoTa) {
    return {
      lop3TienLe: {
        trangThai: 'CHUA_KIEM',
        maDeXuatDoiChieu: [],
        danhSachTB: [],
      },
      coPhatSinh: [],
    };
  }

  let rawNguoc;
  try {
    rawNguoc = deps.tienLeNguocFn(maChinhSo, danhSachUngVien, thongTinHang);
  } catch {
    return {
      lop3TienLe: {
        trangThai: 'CHUA_KIEM',
        maDeXuatDoiChieu: [],
        danhSachTB: [],
      },
      coPhatSinh: [],
    };
  }

  if (!Array.isArray(rawNguoc)) {
    return {
      lop3TienLe: {
        trangThai: 'CHUA_KIEM',
        maDeXuatDoiChieu: [],
        danhSachTB: [],
      },
      coPhatSinh: [],
    };
  }

  const hopLe = rawNguoc.filter((x) => {
    const ma = chuanMa8(x?.hs);
    return Boolean(ma && ma !== maChinhSo);
  });

  if (!hopLe.length) {
    return {
      lop3TienLe: {
        trangThai: 'KHONG_CO',
        maDeXuatDoiChieu: [],
        danhSachTB: [],
      },
      coPhatSinh: [],
    };
  }

  const maDeXuatDoiChieu = [...new Set(hopLe.map((x) => chuanMa8(x.hs)).filter(Boolean))];
  const danhSachTB = [];
  for (const x of hopLe) {
    const ma = chuanMa8(x.hs);
    for (const tb of Array.isArray(x.tb) ? x.tb : []) {
      danhSachTB.push({
        maHs: ma,
        soHieu: tb.so || tb.soHieu || null,
        nam: tb.nam || null,
        tenHang: tb.ten || tb.tenHang || null,
        diemGiong: typeof tb.diem === 'number' ? tb.diem : null,
        trungKhit: Boolean(tb.trungKhit),
        maDaBietGop: Boolean(tb.maDaBietGop || x.maDaBietGop),
      });
    }
  }

  return {
    lop3TienLe: {
      trangThai: 'CO_NGUOC_CHIEU',
      maDeXuatDoiChieu,
      danhSachTB,
    },
    coPhatSinh: [CO_RUI_RO.CANH_BAO_TIEN_LE_NGUOC],
  };
}

async function phanTichLop4Qd2079(maChinhSo, danhSachUngVien, deps) {
  let trangThaiNguon = null;
  try {
    trangThaiNguon = await deps.trangThaiDanhMucFn();
  } catch {
    trangThaiNguon = null;
  }

  // Luật L6: chưa có dữ liệu / không đọc được trạng thái -> bắt buộc CHUA_KIEM, cấm trả KHONG_CO
  if (!trangThaiNguon || trangThaiNguon.trangThai !== 'CO_DU_LIEU') {
    return {
      lop4Qd2079: {
        trangThai: 'CHUA_KIEM',
        nguonTrangThai: trangThaiNguon?.trangThai || 'CHUA_CO_DU_LIEU',
        tinHieuRuiRo: [],
      },
      coPhatSinh: [],
    };
  }

  const maCanTra = [...new Set([maChinhSo, ...danhSachUngVien].filter(Boolean))];
  if (!maCanTra.length) {
    return {
      lop4Qd2079: {
        trangThai: 'CHUA_KIEM',
        nguonTrangThai: trangThaiNguon.trangThai,
        tinHieuRuiRo: [],
      },
      coPhatSinh: [],
    };
  }
  const tinHieuRuiRo = [];
  const daCo = new Set();

  try {
    for (const ma of maCanTra) {
      const ds = await deps.tinHieuDanhMucFn(ma);
      if (!Array.isArray(ds)) {
        return {
          lop4Qd2079: {
            trangThai: 'CHUA_KIEM',
            nguonTrangThai: 'CO_DU_LIEU',
            tinHieuRuiRo: [],
          },
          coPhatSinh: [],
        };
      }
      for (const item of ds) {
        if (!item) continue;
        const khoaItem = `${item.maKhop || ma}|${item.maLienQuan || ''}|${item.nhan || NHAN_QD2079}`;
        if (daCo.has(khoaItem)) continue;
        daCo.add(khoaItem);
        const nhanChuan = laNhanQd2079(item.nhan) ? item.nhan : NHAN_QD2079;
        tinHieuRuiRo.push({
          ...item,
          nhan: nhanChuan,
          ghiChu: item.ghiChu
            || 'Tín hiệu rủi ro phân loại theo AHTN 2017 — không phải căn cứ pháp lý; đối chiếu biểu thuế hiện hành.',
        });
      }
    }
  } catch {
    return {
      lop4Qd2079: {
        trangThai: 'CHUA_KIEM',
        nguonTrangThai: 'CO_DU_LIEU',
        tinHieuRuiRo: [],
      },
      coPhatSinh: [],
    };
  }

  if (!tinHieuRuiRo.length) {
    return {
      lop4Qd2079: {
        trangThai: 'KHONG_CO',
        nguonTrangThai: 'CO_DU_LIEU',
        tinHieuRuiRo: [],
      },
      coPhatSinh: [],
    };
  }

  return {
    lop4Qd2079: {
      trangThai: 'CO_TIN_HIEU',
      nguonTrangThai: 'CO_DU_LIEU',
      tinHieuRuiRo,
    },
    coPhatSinh: [CO_RUI_RO.CO_TIN_HIEU_QD_2079],
  };
}

function laDongLoaiKhac(chinh) {
  if (chinh.lookup?.breadcrumb?.isResidual === true) return true;
  const ten = String(chinh.row?.vn || '').replace(/^[-\s–]+/, '').trim();
  return /^(?:loại\s+)?khác$/iu.test(ten);
}

function taoLoiKhuyenNghiepVu({
  maChinhGiuNguyen,
  coRuiRo,
  lop1Thue,
  lop2ChinhSach,
  lop3TienLe,
  lop4Qd2079,
}) {
  const phan = [];
  if (coRuiRo.includes(CO_RUI_RO.CHENH_LECH_THUE_CAO)) {
    phan.push(
      `Chênh lệch giữa các mã ứng viên đạt ${lop1Thue.bienDoChenhLech} điểm thuế; bắt buộc hạ trạng thái để chuyên viên soát lại, giữ nguyên mã chính ${maChinhGiuNguyen}.`,
    );
  }
  if (coRuiRo.includes(CO_RUI_RO.CANH_BAO_TIEN_LE_NGUOC)) {
    const soTb = lop3TienLe.danhSachTB.slice(0, 3).map((t) => t.soHieu).filter(Boolean).join(', ');
    phan.push(
      `Có tiền lệ TB-TCHQ ngược chiều (${soTb || 'đã ghi nhận'}) trỏ sang ${lop3TienLe.maDeXuatDoiChieu.join(', ')}; chỉ dùng để đối chiếu, không tự đổi mã chính.`,
    );
  }
  if (coRuiRo.includes(CO_RUI_RO.NHANH_CO_CBPG)) {
    phan.push(
      `Mã thuộc diện áp thuế chống bán phá giá (${lop1Thue.cbpg.quyetDinh.join(', ')}); kiểm tra ngay nước xuất xứ và nhà sản xuất.`,
    );
  }
  if (coRuiRo.includes(CO_RUI_RO.RCEP_TOI_UU_HON_ACFTA)) {
    phan.push(
      `Xuất xứ bị loại trừ ở ACFTA; ưu tiên xin C/O ${lop1Thue.rcep?.co || 'RCEP'} để hưởng mức thuế ${lop1Thue.rcep?.rate ?? 0} thay vì mức MFN ${lop1Thue.mfn ?? '?'}.`,
    );
  }
  if (coRuiRo.includes(CO_RUI_RO.FTA_CAO_HON_MFN)) {
    const coFtaKhacReHonMfn = Boolean(
      lop1Thue.acfta?.caoHonMfn
      && lop1Thue.ftaTotNhat
      && !lop1Thue.ftaTotNhat.caoHonMfn
      && (lop1Thue.mfn === null || lop1Thue.ftaTotNhat.rate < lop1Thue.mfn),
    );
    if (coFtaKhacReHonMfn) {
      phan.push(
        `Mức ACFTA (${lop1Thue.acfta.rate}) cao hơn MFN (${lop1Thue.mfn}); không dùng C/O mẫu E, chuyển sang xin C/O ${lop1Thue.ftaTotNhat.co} để hưởng mức thuế ${lop1Thue.ftaTotNhat.rate}.`,
      );
    } else {
      phan.push('Mức thuế ưu đãi FTA tốt nhất đang cao hơn MFN; khuyến nghị khai MFN, không dùng C/O gây thiệt thuế.');
    }
  }
  // Mức vừa khuyên là của cột năm đã qua thì nói luôn (câu của lib/fta.js), không để đọc thành mức năm nay.
  const mucCotCu = [coRuiRo.includes(CO_RUI_RO.RCEP_TOI_UU_HON_ACFTA) && lop1Thue.rcep, lop1Thue.coCanXin && lop1Thue.ftaTotNhat];
  phan.push(...new Set(mucCotCu.filter((f) => f?.needsReview).map((f) => f.noteVi)));
  if (coRuiRo.includes(CO_RUI_RO.MFN_BANG_0_SAN)) {
    phan.push('Thuế nhập khẩu MFN vốn đã bằng 0 nên việc loại trừ ACFTA không làm đội thuế nhập khẩu.');
  }
  if (coRuiRo.includes(CO_RUI_RO.CHUYEN_TIEP_HIEU_LUC_THUE)) {
    const tr = lop1Thue.nhayCamChuyenTiep?.truocChuyenTiep;
    const sa = lop1Thue.nhayCamChuyenTiep?.sauChuyenTiep;
    phan.push(
      `Thời điểm khai nằm sát hoặc qua mốc chuyển tiếp hiệu lực ${dinhDangNgayVnTuIso(lop1Thue.nhayCamChuyenTiep?.mocChuyenTiep)} `
      + `(trước mốc: MFN mức ${tr?.mfnApDung ?? '?'}, VAT mức ${tr?.vatApDung ?? '?'}; `
      + `sau mốc nếu chưa gia hạn: MFN mức ${sa?.mfnApDung ?? '?'}, VAT mức ${sa?.vatApDung ?? '?'}).`,
    );
  }
  if (coRuiRo.includes(CO_RUI_RO.CO_DIEU_KIEN_KTCN)) {
    if (lop2ChinhSach.trangThaiKTCN === 'CO_DIEU_KIEN_MIEN') {
      phan.push('Tuân thủ Quy tắc Q3: mã có điều kiện KTCN nhưng thông số hàng không chạm ngưỡng kích hoạt; giữ nguyên chứng từ kỹ thuật để chứng minh miễn khi thông quan hoặc KTSTQ.');
    } else {
      phan.push('Mã có văn bản KTCN gắn điều kiện cụ thể; đối chiếu chứng từ kỹ thuật theo nguyên văn điều kiện.');
    }
  }
  if (lop2ChinhSach.trangThaiKTCN === 'CO_NGHIA_VU' && !coRuiRo.includes(CO_RUI_RO.CO_DIEU_KIEN_KTCN)) {
    phan.push('Bắt buộc hoàn thành thủ tục kiểm tra chuyên ngành / kiểm dịch theo quy định trước hoặc khi thông quan.');
  }
  if (coRuiRo.includes(CO_RUI_RO.CANH_BAO_BAN_CHAT_HANG_ND37)) {
    phan.push('Tuân thủ Quy tắc Q3: cột chính sách theo mã sạch nhưng bản chất hàng có tín hiệu nhạy cảm (NĐ 37/2026/NĐ-CP / quản lý theo chất hoặc tên) — không kết luận hết trách nhiệm.');
  }
  if (coRuiRo.includes(CO_RUI_RO.CO_TIN_HIEU_QD_2079)) {
    phan.push(`Có ${lop4Qd2079.tinHieuRuiRo.length} tín hiệu danh mục rủi ro phân loại theo AHTN 2017 (chỉ tham khảo soát, không phải căn cứ pháp lý).`);
  }
  if (!phan.length) {
    return 'Không phát hiện rủi ro nổi trội trong 4 lớp kiểm soát tự động; đối chiếu hồ sơ thương mại theo quy trình chuẩn.';
  }
  return phan.join(' ');
}

function taoCanCuPhapLySach(chinh, dsUngVienPhanTich, canCuChinhSach) {
  const thueSet = new Set();
  const themThue = (vb) => {
    const s = String(vb || '').trim();
    if (!s || RE_QD2079_CAM.test(s)) return;
    thueSet.add(s);
  };

  if (chinh.timThay) {
    themThue(chinh.lookup?.canCuChiTiet?.mfn?.vanBan || MFN_NGHI_DINH_MAC_DINH);
  }
  if (chinh.mfnTamThoi?.canCuPhapLy?.length) {
    for (const vb of chinh.mfnTamThoi.canCuPhapLy) themThue(vb);
  }
  if (chinh.ftaTotNhat?.canCu) themThue(chinh.ftaTotNhat.canCu);
  if (chinh.rcep?.eligible === true && chinh.rcep?.canCu) themThue(chinh.rcep.canCu);
  if (chinh.acfta?.eligible === true && chinh.acfta?.canCu) themThue(chinh.acfta.canCu);
  if (chinh.vat?.legalBasis) themThue(chinh.vat.legalBasis);

  for (const uv of dsUngVienPhanTich) {
    for (const qd of uv.cbpg?.quyetDinh || []) themThue(qd);
  }

  const chinhSach = [...new Set(
    (canCuChinhSach || []).filter((vb) => vb && !RE_QD2079_CAM.test(String(vb)) && !laVanBanBienGioiHoacBaoCao(vb)),
  )];

  return {
    thue: [...thueSet],
    chinhSach,
  };
}

/**
 * Tính ma trận trọng số rủi ro hải quan 4 lớp (thuần tất định, 0 LLM).
 * @param {object} dauVao
 * @returns {Promise<object>}
 */
async function tinhTrongSoRuiRo(dauVao = {}) {
  const input = dauVao && typeof dauVao === 'object' ? dauVao : {};
  const tuyChon = input.tuyChon && typeof input.tuyChon === 'object' ? input.tuyChon : {};

  // Bất biến L3: giữ nguyên văn maChinh của đầu vào
  const maChinhGiuNguyen = input.maChinh ?? null;
  const maChinhSo = chuanMa8(maChinhGiuNguyen);
  const danhSachUngVien = tachDanhSachUngVien(maChinhSo, input.danhSachUngVien);
  const xuatXu = String(input.xuatXu || 'CN').trim().toUpperCase() || 'CN';
  const thoiDiemKhai = parseNgayKhai(input.ngayKhai, tuyChon.now);
  const ngayKhaiVn = ngayVN(thoiDiemKhai);
  const coCO = input.coCO === true ? true : input.coCO === false ? false : null;
  const thongTinHang = input.thongTinHang && typeof input.thongTinHang === 'object'
    ? input.thongTinHang
    : null;

  // Đầu nối rút-cắm (adapter DI): 0 mạng, 0 Postgres mặc định
  const deps = {
    ftaChoXuatXuFn: typeof tuyChon.ftaChoXuatXuFn === 'function' ? tuyChon.ftaChoXuatXuFn : ftaChoXuatXu,
    acftaForOriginFn: typeof tuyChon.acftaForOriginFn === 'function' ? tuyChon.acftaForOriginFn : acftaForOrigin,
    buildTaxLookupFn: typeof tuyChon.buildTaxLookupFn === 'function' ? tuyChon.buildTaxLookupFn : buildTaxLookup,
    mfnTemporaryOfFn: typeof tuyChon.mfnTemporaryOfFn === 'function' ? tuyChon.mfnTemporaryOfFn : mfnTemporaryOf,
    vatReductionOfFn: typeof tuyChon.vatReductionOfFn === 'function' ? tuyChon.vatReductionOfFn : vatReductionOf,
    registryReviewFn: typeof tuyChon.registryReviewFn === 'function' ? tuyChon.registryReviewFn : registryReview,
    hsListingsFn: typeof tuyChon.hsListingsFn === 'function' ? tuyChon.hsListingsFn : hsListings,
    tienLeNguocFn: typeof tuyChon.tienLeNguocFn === 'function' ? tuyChon.tienLeNguocFn : tienLeNguoc,
    tinHieuDanhMucFn: typeof tuyChon.tinHieuDanhMucFn === 'function'
      ? tuyChon.tinHieuDanhMucFn
      : (ma, opts) => tinHieuDanhMuc(ma, { db: null, ...(opts || {}) }),
    trangThaiDanhMucFn: typeof tuyChon.trangThaiDanhMucFn === 'function'
      ? tuyChon.trangThaiDanhMucFn
      : (opts) => trangThaiDanhMuc({ db: null, ...(opts || {}) }),
  };

  // ── Lớp 1: Thuế, FTA/RCEP, biên độ chênh lệch, CBPG và chuyển tiếp hiệu lực ────────────────
  const phanTichTheoMa = new Map();
  for (const ma of danhSachUngVien) {
    phanTichTheoMa.set(
      ma,
      phanTichThueMotMa(ma, {
        xuatXu,
        thoiDiemKhai,
        ngayKhaiVn,
        coCO,
        thongTinHang,
        deps,
      }),
    );
  }
  const chinh = (maChinhSo && phanTichTheoMa.get(maChinhSo))
    || (danhSachUngVien[0] && phanTichTheoMa.get(danhSachUngVien[0]))
    || phanTichThueMotMa(maChinhSo || '', {
      xuatXu,
      thoiDiemKhai,
      ngayKhaiVn,
      coCO,
      thongTinHang,
      deps,
    });

  const dsUngVienPhanTich = [...phanTichTheoMa.values()];
  const thueThucApHopLe = dsUngVienPhanTich
    .map((x) => x.thueThucAp)
    .filter((n) => typeof n === 'number' && Number.isFinite(n));
  const mfnHopLe = dsUngVienPhanTich
    .map((x) => x.mfn)
    .filter((n) => typeof n === 'number' && Number.isFinite(n));

  const bienDoChenhLech = dsUngVienPhanTich.length >= 2 && thueThucApHopLe.length >= 2
    ? Number((Math.max(...thueThucApHopLe) - Math.min(...thueThucApHopLe)).toFixed(4))
    : 0;
  const bienDoChenhLechMfn = dsUngVienPhanTich.length >= 2 && mfnHopLe.length >= 2
    ? Number((Math.max(...mfnHopLe) - Math.min(...mfnHopLe)).toFixed(4))
    : 0;

  const cbpgQuyetDinhGop = [...new Set(dsUngVienPhanTich.flatMap((x) => x.cbpg.quyetDinh))];
  const cbpgChiTietGop = dsUngVienPhanTich.flatMap((x) => x.cbpg.chiTiet);
  const coCbpg = dsUngVienPhanTich.some((x) => x.cbpg.coCbpg);

  const nhayCamChuyenTiep = tinhKichBanChuyenTiep(chinh, ngayKhaiVn, deps);

  const coLop1 = [];
  if (chinh.rcepToiUuHonAcfta) coLop1.push(CO_RUI_RO.RCEP_TOI_UU_HON_ACFTA);
  if (chinh.coFtaCaoHonMfn) coLop1.push(CO_RUI_RO.FTA_CAO_HON_MFN);
  if (chinh.mfnBang0San) coLop1.push(CO_RUI_RO.MFN_BANG_0_SAN);
  if (bienDoChenhLech >= NGUONG_CHENH_LECH_THUE_CAO) coLop1.push(CO_RUI_RO.CHENH_LECH_THUE_CAO);
  if (coCbpg) coLop1.push(CO_RUI_RO.NHANH_CO_CBPG);
  if (nhayCamChuyenTiep.coNhayCam) coLop1.push(CO_RUI_RO.CHUYEN_TIEP_HIEU_LUC_THUE);

  const ftaTotNhatMaChinh = chinh.ftaTotNhat;
  const canDuPhongCoKhiChuyenTiep = Boolean(
    nhayCamChuyenTiep.coNhayCam
    && ftaTotNhatMaChinh
    && !ftaTotNhatMaChinh.caoHonMfn
    && chinh.mfnNen !== null
    && ftaTotNhatMaChinh.rate < chinh.mfnNen,
  );
  const ftaReHonMfn = Boolean(
    ftaTotNhatMaChinh
    && !ftaTotNhatMaChinh.caoHonMfn
    && (
      chinh.mfn === null
      || ftaTotNhatMaChinh.rate < chinh.mfn
      || canDuPhongCoKhiChuyenTiep
    ),
  );
  const coCanXin = ftaReHonMfn ? ftaTotNhatMaChinh.co : null;

  const lop1Thue = {
    mfn: chinh.mfn,
    mfnNen: chinh.mfnNen,
    mfnTamThoi: chinh.mfnTamThoi,
    acfta: chinh.acfta,
    rcep: chinh.rcep,
    ftaTotNhat: ftaTotNhatMaChinh,
    thueTotNhat: ftaTotNhatMaChinh ? ftaTotNhatMaChinh.rate : chinh.mfn,
    coCanXin,
    vat: chinh.vat,
    cbpg: {
      coCbpg,
      quyetDinh: cbpgQuyetDinhGop,
      chiTiet: cbpgChiTietGop,
    },
    bienDoChenhLech,
    bienDoChenhLechMfn,
    nhayCamChuyenTiep,
    chiTietUngVien: dsUngVienPhanTich.map((x) => ({
      maHs: x.hs,
      mfn: x.mfn,
      mfnNen: x.mfnNen,
      thueThucAp: x.thueThucAp,
      acftaEligible: x.acfta.eligible,
      acftaRate: x.acfta.rate,
      rcepEligible: x.rcep?.eligible ?? null,
      rcepRate: x.rcep?.rate ?? null,
      coCbpg: x.cbpg.coCbpg,
    })),
  };

  // ── Lớp 2: Chính sách KTCN gắn điều kiện & bản chất hàng NĐ 37/2026 ────────────────────────
  const kqLop2 = phanTichLop2ChinhSach(chinh, { ngayKhaiVn, thongTinHang, deps });
  const { lop2ChinhSach } = kqLop2;

  // ── Lớp 3: Tiền lệ TB-TCHQ ngược chiều (chỉ để đối chiếu, giữ nguyên mã chính) ──────────────
  const kqLop3 = phanTichLop3TienLe(maChinhSo, danhSachUngVien, thongTinHang, deps);
  const { lop3TienLe } = kqLop3;

  // ── Lớp 4: Tín hiệu QĐ 2079 bậc C (tách rời tuyệt đối khỏi canCuPhapLy & girRulesApplied) ──
  const kqLop4 = await phanTichLop4Qd2079(maChinhSo, danhSachUngVien, deps);
  const { lop4Qd2079 } = kqLop4;

  // ── Tổng hợp cờ rủi ro, mức rủi ro và trạng thái khuyến nghị ───────────────────────────────
  const coRuiRo = [...new Set([
    ...coLop1,
    ...kqLop2.coPhatSinh,
    ...kqLop3.coPhatSinh,
    ...kqLop4.coPhatSinh,
  ])];

  const tienLeNguocNangCao = coRuiRo.includes(CO_RUI_RO.CANH_BAO_TIEN_LE_NGUOC)
    && (bienDoChenhLech > 0 || bienDoChenhLechMfn > 0 || laDongLoaiKhac(chinh));

  let mucRuiRo = 'THAP';
  if (
    coRuiRo.includes(CO_RUI_RO.CHENH_LECH_THUE_CAO)
    || coRuiRo.includes(CO_RUI_RO.NHANH_CO_CBPG)
    || tienLeNguocNangCao
  ) {
    mucRuiRo = 'CAO';
  } else if (
    coRuiRo.includes(CO_RUI_RO.CANH_BAO_TIEN_LE_NGUOC)
    || coRuiRo.includes(CO_RUI_RO.RCEP_TOI_UU_HON_ACFTA)
    || coRuiRo.includes(CO_RUI_RO.FTA_CAO_HON_MFN)
    || coRuiRo.includes(CO_RUI_RO.CHUYEN_TIEP_HIEU_LUC_THUE)
    || coRuiRo.includes(CO_RUI_RO.CO_DIEU_KIEN_KTCN)
    || coRuiRo.includes(CO_RUI_RO.CANH_BAO_BAN_CHAT_HANG_ND37)
    || coRuiRo.includes(CO_RUI_RO.CO_TIN_HIEU_QD_2079)
    || lop2ChinhSach.trangThaiKTCN === 'CO_NGHIA_VU'
    || lop2ChinhSach.vanBanHetHieuLuc.length > 0
  ) {
    mucRuiRo = 'TRUNG_BINH';
  }

  let trangThaiKhuyenNghi = 'BINH_THUONG';
  if (
    mucRuiRo === 'CAO'
    || coRuiRo.includes(CO_RUI_RO.CHENH_LECH_THUE_CAO)
    || coRuiRo.includes(CO_RUI_RO.NHANH_CO_CBPG)
    || coRuiRo.includes(CO_RUI_RO.CANH_BAO_TIEN_LE_NGUOC)
  ) {
    trangThaiKhuyenNghi = 'CAN_SOAT_LAI_KHONG_TU_CHOT';
  } else if (mucRuiRo === 'TRUNG_BINH') {
    trangThaiKhuyenNghi = 'CAN_SOAT_CO_DIEU_KIEN';
  }

  // Luật 7a: canCuPhapLy và girRulesApplied tuyệt đối sạch khỏi QD_2079_BAC_C
  const canCuPhapLy = taoCanCuPhapLySach(chinh, dsUngVienPhanTich, kqLop2.canCuChinhSach);
  const girRulesApplied = [];

  const loiKhuyenNghiepVu = taoLoiKhuyenNghiepVu({
    maChinhGiuNguyen,
    coRuiRo,
    lop1Thue,
    lop2ChinhSach,
    lop3TienLe,
    lop4Qd2079,
  });

  const ketQua = lamSachPhanTram({
    maChinhGiuNguyen,
    mucRuiRo,
    trangThaiKhuyenNghi,
    coRuiRo,
    lop1Thue,
    lop2ChinhSach,
    lop3TienLe,
    lop4Qd2079,
    canCuPhapLy,
    girRulesApplied,
    loiKhuyenNghiepVu,
    sieuDuLieu: {
      phienBanHopDong: 's4@1',
      congTac: CO_TRIEN_KHAI,
      khongDungLlm: true,
      ngayKhai: ngayKhaiVn,
      xuatXu,
      coCO,
    },
  });
  // Bất biến L3: giữ nguyên văn maChinh đầu vào
  ketQua.maChinhGiuNguyen = maChinhGiuNguyen;
  return ketQua;
}

module.exports = {
  CO_TRIEN_KHAI,
  CO_RUI_RO,
  dangBatTrongSoRuiRo,
  tinhTrongSoRuiRo,
};
