'use strict';
/**
 * lib/tri-thuc/tu-dien-chuan-dau-ra.js — Vòng P2 (chỉ đạo CEO 09/12/2026):
 * Đúc từ điển chuẩn ở CUỐI chuỗi (Tìm kiếm -> Đi bậc & Phản biện -> So sánh & kiemVet)
 * và Cửa tắt đầu chuỗi có kiểm lại điều kiện bắt buộc + hiệu lực luật sống.
 *
 * Bất biến:
 *   - Thuần tất định: 0 gọi LLM, 0 mạng, 0 đọc process.env, 0 ghi tệp, 0 chạm đường khách api/.
 *   - Chỉ sử dụng hàm ghim/chu/cheThongTin từ ghim-toa-do.js, kiemVet từ kiem-vet.js và
 *     kiemBatBienNguDem từ ngu-dem.js (0 viết lại logic tọa độ, 0 ghi đè kết luận M-82).
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ghim, chu, cheThongTin } = require('./ghim-toa-do');
const { kiemVet } = require('./kiem-vet');
const { conTrucTiepBieu, thongTinNutBieu, chuanMaBieu } = require('./bac-bieu');
const { dauCum, tenHopLe } = require('./ten-tu-thong-bao');
const { kiemBatBienNguDem } = require('./ngu-dem');

const TEP_TAX_MAC_DINH = path.join(__dirname, '..', '..', 'data', 'tax.json');
let KHO_TAX_CACHE = null;
const CACHE_RE_CUM = new Map();
const TRAN_CACHE_RE_CUM = 4096;
const CACHE_KIEM_VET_SONG = new Map();
const TRAN_CACHE_KIEM_VET = 2048;

const TRANG_THAI_DUC = Object.freeze({
  DA_DUC_CHUAN: 'DA_DUC_CHUAN',
  TU_CHOI_DUC: 'TU_CHOI_DUC',
});

const TRANG_THAI_TRA = Object.freeze({
  TRUNG_TU_DIEN_CHUAN: 'TRUNG_TU_DIEN_CHUAN',
  CAN_HOI_NGAY_TU_TU_DIEN_CHUAN: 'CAN_HOI_NGAY_TU_TU_DIEN_CHUAN',
  LECH_DIEU_KIEN: 'LECH_DIEU_KIEN',
  BI_CHAN_LOAI_TRU: 'BI_CHAN_LOAI_TRU',
  HET_HIEU_LUC_LUAT: 'HET_HIEU_LUC_LUAT',
  KHONG_KHOP: 'KHONG_KHOP',
});

const RE_PHI_HANG_HOA = /(?:voucher|e-?voucher|coupon|gift\s*card|phiếu\s*ưu\s*đãi|mã\s*giảm\s*giá|dịch\s*vụ|代金券|优惠卷|优惠券|礼品卡)/iu;
const RE_CJK = /[\u3400-\u9fff\uf900-\ufaff]/u;

// Nơi một dữ kiện quyết định của mục được biết ra:
//   MO_TA   : chính lời mô tả gốc đã nói (máy tự đọc ra, hoặc câu trả lời trích được nguyên văn từ lời đó);
//   TRA_LOI : chỉ có khi hỏi thêm (khách chọn, nhân viên cho biết). Không được coi là đã biết ở lần tra sau.
const NGUON_DU_KIEN = Object.freeze({ MO_TA: 'MO_TA', TRA_LOI: 'TRA_LOI' });
const KHOA_NHOM_HANG = 'nhomHang4So';

// Danh sách cụm phụ tùng / bộ phận / bao bì / dụng cụ đi kèm mặc định khi mục chuẩn là máy/sản phẩm nguyên chiếc.
const CUM_LOAI_TRU_MAC_DINH = Object.freeze([
  'phụ tùng', 'linh kiện', 'bộ phận', 'thay thế', 'phụ kiện',
  'vỏ bọc', 'vỏ nhựa', 'vỏ máy', 'túi đựng', 'ba lô đựng', 'hộp đựng', 'hộp giấy', 'bao bì',
  'gioăng', 'phớt', 'cánh bơm', 'mũi khoan', 'cuộn hút', 'đế van',
  'bảng mạch', 'bo mạch', 'pin thay thế', 'ắc quy', 'dây nguồn', 'lốp cao su',
  'cột đèn', 'máy kiểm tra', 'máy siết', 'giá đỡ', 'dũa', 'khuôn nhựa',
]);

const chuoiSach = (v) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const chuanKhoa = (v) => chuoiSach(v).toLocaleLowerCase('vi');

function napTaxMap(tuyChon = {}) {
  if (tuyChon.taxMap && typeof tuyChon.taxMap === 'object') return tuyChon.taxMap;
  const tepTax = tuyChon.tepTax || TEP_TAX_MAC_DINH;
  if (tepTax === TEP_TAX_MAC_DINH && KHO_TAX_CACHE) return KHO_TAX_CACHE;
  const parsed = JSON.parse(fs.readFileSync(tepTax, 'utf8'));
  if (tepTax === TEP_TAX_MAC_DINH) KHO_TAX_CACHE = parsed;
  return parsed;
}

function dinhDangNgon(s) {
  if (RE_CJK.test(s)) return 'zh';
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu.test(s)) return 'vi';
  return 'en';
}

function thoatRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function chuaCumAnToan(vanBanChuanHoa, cumChuanHoa) {
  if (!vanBanChuanHoa || !cumChuanHoa) return false;
  if (!vanBanChuanHoa.includes(cumChuanHoa)) return false;
  if (RE_CJK.test(cumChuanHoa)) {
    return true;
  }
  let re = CACHE_RE_CUM.get(cumChuanHoa);
  if (!re) {
    re = new RegExp(`(?<![\\p{L}\\p{N}])${thoatRegex(cumChuanHoa)}(?![\\p{L}\\p{N}])`, 'u');
    if (CACHE_RE_CUM.size >= TRAN_CACHE_RE_CUM) {
      CACHE_RE_CUM.delete(CACHE_RE_CUM.keys().next().value);
    }
    CACHE_RE_CUM.set(cumChuanHoa, re);
  }
  return re.test(vanBanChuanHoa);
}

function khoaVanTayVet(vetKiemTra) {
  try {
    const chuoi = JSON.stringify(vetKiemTra ?? null);
    if (typeof chuoi !== 'string') return null;
    return crypto.createHash('sha256').update(chuoi, 'utf8').digest('hex');
  } catch {
    return null;
  }
}

function luuCacheKiemVet(khoa, hopLe) {
  if (!CACHE_KIEM_VET_SONG.has(khoa) && CACHE_KIEM_VET_SONG.size >= TRAN_CACHE_KIEM_VET) {
    CACHE_KIEM_VET_SONG.delete(CACHE_KIEM_VET_SONG.keys().next().value);
  }
  CACHE_KIEM_VET_SONG.set(khoa, Boolean(hopLe));
}

/**
 * Tính vân tay luật (SHA-256) gắn với dòng Biểu thuế 8 số và toàn bộ nguyên văn idCau căn cứ.
 * Dùng để tự vô hiệu bản ghi chuẩn khi Biểu thuế hoặc chú giải gốc thay đổi.
 */
function tinhVanTayLuat({ maHsChot, canCuCau = [], taxMap, thuMucLuat } = {}) {
  const ma = String(maHsChot || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(ma)) return { ok: false, vanTay: null, lyDo: 'MA_HS_KHONG_HOP_LE' };

  const dongTax = taxMap && taxMap[ma];
  if (!dongTax) return { ok: false, vanTay: null, lyDo: 'MA_HS_KHONG_TON_TAI_TRONG_TAX' };

  const ids = [...new Set((Array.isArray(canCuCau) ? canCuCau : [])
    .map((c) => chuoiSach(c?.idCau || c?.id || ''))
    .filter(Boolean))].sort();
  if (ids.length === 0) return { ok: false, vanTay: null, lyDo: 'THIEU_CAN_CU_CAU' };

  const noiDungCau = [];
  for (const idCau of ids) {
    const vanBan = chu(idCau, thuMucLuat);
    if (vanBan == null) {
      return { ok: false, vanTay: null, lyDo: `ID_CAU_KHONG_TON_TAI:${idCau}` };
    }
    noiDungCau.push({ idCau, vanBan: chuoiSach(vanBan) });
  }

  const goc = JSON.stringify({
    maHsChot: ma,
    vn: chuoiSach(dongTax.vn || ''),
    en: chuoiSach(dongTax.en || ''),
    noiDungCau,
  });
  const vanTay = crypto.createHash('sha256').update(goc, 'utf8').digest('hex');
  return { ok: true, vanTay, lyDo: null };
}

function chuanHoaDieuKien(ds = []) {
  if (!Array.isArray(ds)) return [];
  const kq = [];
  for (const d of ds) {
    if (!d || typeof d !== 'object') continue;
    const khoa = chuoiSach(d.khoa || '');
    const toanTu = chuoiSach(d.toanTu || 'eq').toLowerCase();
    const idCau = chuoiSach(d.idCau || '');
    if (!khoa) continue;
    kq.push({
      khoa,
      toanTu,
      giaTri: d.giaTri ?? null,
      ...(d.donVi ? { donVi: chuoiSach(d.donVi) } : {}),
      ...(d.cauHoiVi ? { cauHoiVi: chuoiSach(d.cauHoiVi) } : {}),
      ...(idCau ? { idCau } : {}),
      ...(d.nhan ? { nhan: chuoiSach(d.nhan) } : {}),
      ...(Object.values(NGUON_DU_KIEN).includes(d.nguonDuKien) ? { nguonDuKien: d.nguonDuKien } : {}),
      ...(d.trich ? { trich: chuoiSach(d.trich) } : {}),
      ...(d.loiTraLoi ? { loiTraLoi: cheThongTin(chuoiSach(d.loiTraLoi)) } : {}),
    });
  }
  return kq;
}

const nhanNut = (id) => chuoiSach(chu(id) || '').replace(/^[\s-]+/u, '').replace(/[\s:]+$/u, '');

/** Lời trích của một câu trả lời, chỉ nhận khi nằm nguyên văn (đúng ranh giới chữ) trong lời mô tả gốc. */
function trichTrongMoTa(trich, moTaNorm) {
  const t = chuanKhoa(trich);
  return t.length >= 2 && chuaCumAnToan(moTaNorm, t) ? chuoiSach(trich) : null;
}

/**
 * Dựng ĐIỀU KIỆN của mục từ chính vết đi bậc: mỗi bước mà cây biểu có từ hai nhánh trở lên là một dữ kiện quyết định.
 * Vết đã qua kiemVet thì không bỏ bậc nào, nên danh sách này luôn đủ, không phụ thuộc người gửi có kê hay không.
 *   duKien (các câu đã trả lời, khuôn sổ ca S7): [{ khoa, giaTri, trich? | bangChung: { trich } }].
 *   - câu trả lời trích được nguyên văn từ lời mô tả gốc -> MO_TA, kèm lời trích;
 *   - duKienDayDu = true (người gửi cam đoan đã kê hết câu đã hỏi) mà bước không có câu trả lời nào -> MO_TA: máy tự đọc ra;
 *   - còn lại: TRA_LOI, tức là chưa biết, phải hỏi ở lần tra sau.
 * Dữ kiện khác (không phải câu cây biểu, ví dụ facts của ERP) mà lời mô tả gốc không nói thì cũng thành điều kiện.
 */
function dungDieuKienTuVet({ vet = [], duKien = [], duKienDayDu = false, moTa = '' } = {}) {
  const moTaNorm = chuanKhoa(moTa);
  const dsDuKien = (Array.isArray(duKien) ? duKien : []).filter((d) => d && typeof d === 'object' && d.khoa && d.hopLe !== false
    && chuoiSach(d.giaTri) && chuoiSach(d.giaTri) !== 'KHONG_RO');
  const daDung = new Set();
  const loiTrich = (d) => trichTrongMoTa(d?.trich ?? d?.bangChung?.trich, moTaNorm);
  const ra = [];
  for (const [i, buoc] of (Array.isArray(vet) ? vet : []).entries()) {
    const nut = chuoiSach(buoc?.chon);
    if (!chuanMaBieu(nut)) continue;
    const chaId = thongTinNutBieu(nut)?.cha || null;
    if (i > 0 && (!chaId || conTrucTiepBieu(chaId).length < 2)) continue;
    const khoa = i === 0 ? KHOA_NHOM_HANG : `chon_duoi_${chaId.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    const giaTri = i === 0 ? `NHOM_${chuanMaBieu(nut)}` : nut;
    const cua = dsDuKien.filter((d) => {
      const dung = i === 0
        ? chuoiSach(d.giaTri) === giaTri
        : (d.khoa === khoa || chuoiSach(d.giaTri) === nut);
      if (dung) daDung.add(d);
      return dung;
    });
    const trich = cua.map(loiTrich).find(Boolean) || null;
    const loiTraLoi = trich ? null : chuoiSach(cua.map((d) => d.trich ?? d.bangChung?.trich).find(Boolean)); // lời của câu trả lời, cho người soát đọc
    const nhan = nhanNut(nut);
    const laLoaiKhac = Boolean(thongTinNutBieu(nut)?.loaiKhac);
    ra.push({
      khoa,
      toanTu: 'eq',
      giaTri,
      nhan: laLoaiKhac && chaId ? `${nhan} (dưới "${nhanNut(chaId)}")` : nhan,
      cauHoiVi: laLoaiKhac && chaId
        ? `Hàng có thuộc "${nhanNut(chaId)}" mà không đúng dòng nào khác cùng cấp không?`
        : `Hàng có đúng là "${nhan}" không?`,
      idCau: nut,
      nguonDuKien: trich || (duKienDayDu === true && !cua.length) ? NGUON_DU_KIEN.MO_TA : NGUON_DU_KIEN.TRA_LOI,
      ...(trich ? { trich } : {}),
      ...(loiTraLoi ? { loiTraLoi } : {}),
    });
  }
  for (const d of dsDuKien) {
    if (daDung.has(d) || /^(?:chon_duoi_|nhanDangNhom:|hoiMo)/.test(String(d.khoa))) continue;
    if (loiTrich(d) || trichTrongMoTa(d.giaTri, moTaNorm)) continue; // lời mô tả gốc đã nói
    ra.push({
      khoa: String(d.khoa),
      toanTu: 'eq',
      giaTri: chuoiSach(d.giaTri),
      ...(d.cauHoiVi ? { cauHoiVi: d.cauHoiVi } : {}),
      nguonDuKien: NGUON_DU_KIEN.TRA_LOI,
    });
  }
  return ra;
}

/**
 * Tên ngắn của chính món hàng: danh từ hàng ở đầu câu bản chất do Bước 0 đọc ra (không được thì đầu câu mô tả gốc).
 * Tên phải nằm nguyên văn trong lời mô tả gốc: máy không đặt tên mới. Không ra tên thì trả null.
 */
function rutTenNgan(moTa) {
  const { hieuHangBuoc0 } = require('./buoc-0-hieu-hang'); // nạp muộn: chỉ lúc đúc mới cần Bước 0
  const goc = chuoiSach(moTa);
  const gocNorm = chuanKhoa(goc);
  let banChat = '';
  try { banChat = hieuHangBuoc0({ moTaKhach: goc }).tenBanChatVi || ''; } catch { banChat = ''; }
  for (const nguon of [banChat, goc.split(/ — | - /)[0]]) {
    const ten = dauCum(nguon);
    if (tenHopLe(ten) && ten !== gocNorm && chuaCumAnToan(gocNorm, ten)) return ten;
  }
  return null;
}

/**
 * Đúc một mục từ điển chuẩn ở CUỐI chuỗi phân loại.
 * Chỉ chấp nhận khi đã qua đủ 3 chặng: Tìm kiếm -> Đi bậc & Phản biện (kiemVet) -> So sánh sạch câu hỏi.
 */
function ducMucTuDienChuan(ketQuaChuoi = {}, tuyChon = {}) {
  if (!ketQuaChuoi || typeof ketQuaChuoi !== 'object') {
    return { trangThai: TRANG_THAI_DUC.TU_CHOI_DUC, lyDoTuChoi: ['DU_LIEU_KHONG_HOP_LE'], mucChuan: null };
  }

  const lyDoTuChoi = [];
  const thuMucLuat = tuyChon.thuMucLuat;
  const taxMap = napTaxMap(tuyChon);
  const ngayDuc = tuyChon.ngay || new Date().toISOString().slice(0, 10);

  // 1. Chặng Tìm kiếm (timKiem)
  const tenHangRaw = chuoiSach(ketQuaChuoi.tenHang ?? ketQuaChuoi.moTaHang ?? ketQuaChuoi.tenBanChatVi ?? '');
  const tenHangSach = cheThongTin(tenHangRaw);
  const tenBanChatVi = cheThongTin(chuoiSach(ketQuaChuoi.tenBanChatVi || tenHangSach));
  if (tenHangSach.length < 2 || tenBanChatVi.length < 2) {
    lyDoTuChoi.push('THIEU_TEN_HANG_HOAC_BAN_CHAT');
  }
  if (ketQuaChuoi.laPhiHangHoa === true || RE_PHI_HANG_HOA.test(tenHangSach)) {
    lyDoTuChoi.push('PHI_HANG_HOA_KHONG_DUC');
  }
  const soNhomUngVien = Number(ketQuaChuoi.soNhomUngVien);
  if (!Number.isFinite(soNhomUngVien) || soNhomUngVien < 1) {
    lyDoTuChoi.push('CHUA_QUA_CHANG_TIM_KIEM');
  }

  // 2. Chặng Đi bậc & Phản biện luật (phanBien)
  const maHsChot = String(ketQuaChuoi.maHsChot || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(maHsChot) || !taxMap[maHsChot]) {
    lyDoTuChoi.push('MA_HS_KHONG_HOP_LE_TRONG_TAX');
  }

  const dsCanCu = Array.isArray(ketQuaChuoi.canCuCau) ? ketQuaChuoi.canCuCau : [];
  const canCuDaGhim = [];
  const toaDoGhim = [];
  if (dsCanCu.length === 0) {
    lyDoTuChoi.push('THIEU_CAN_CU_CAU');
  } else {
    for (const c of dsCanCu) {
      const idCau = chuoiSach(c?.idCau || c?.id || '');
      const trich = c?.trich ?? c?.cau;
      if (!idCau || chu(idCau, thuMucLuat) == null) {
        lyDoTuChoi.push(`ID_CAU_KHONG_TON_TAI:${idCau || 'rong'}`);
        continue;
      }
      const vanBan = trich !== undefined && trich !== null ? String(trich) : chu(idCau, thuMucLuat);
      const rGhim = ghim(idCau, vanBan, { thuMuc: thuMucLuat });
      if (!rGhim.ok) {
        lyDoTuChoi.push(`KHONG_GHIM_DUOC:${idCau}`);
        continue;
      }
      canCuDaGhim.push({ idCau, trich: rGhim.nguyenVan });
      toaDoGhim.push({ id: idCau, nut: rGhim.nut, tu: rGhim.tu, den: rGhim.den, cau: rGhim.nguyenVan });
    }
  }

  const vetKiemTra = ketQuaChuoi.vetKiemTra;
  if (!vetKiemTra || !Array.isArray(vetKiemTra.vet) || vetKiemTra.vet.length === 0) {
    lyDoTuChoi.push('THIEU_VET_KIEM_TRA');
  } else {
    const kqVet = kiemVet(vetKiemTra);
    if (!thuMucLuat) {
      const khoaVet = khoaVanTayVet(vetKiemTra);
      if (khoaVet !== null) {
        luuCacheKiemVet(khoaVet, Boolean(kqVet.dat && kqVet.sai === 0));
      }
    }
    if (!kqVet.dat || kqVet.sai !== 0) {
      lyDoTuChoi.push('KIEM_VET_KHONG_DAT');
    } else if (/^\d{8}$/.test(maHsChot)) {
      const buocCuoi = vetKiemTra.vet[vetKiemTra.vet.length - 1];
      if (chuoiSach(buocCuoi?.chon) !== `bieu:${maHsChot}`) {
        lyDoTuChoi.push('VET_KHONG_KHOP_MA_HS_CHOT');
      }
    }
  }

  // 3. Chặng So sánh & Sạch câu hỏi (soSanh)
  if (ketQuaChuoi.daDoiChieuDoiThu !== true) {
    lyDoTuChoi.push('CHUA_QUA_CHANG_SO_SANH_DOI_THU');
  }
  if (ketQuaChuoi.conTranhChapChuaGiai === true) {
    lyDoTuChoi.push('CON_TRANH_CHAP_CHUA_GIAI');
  }
  if (Array.isArray(ketQuaChuoi.cauHoiConThieu) && ketQuaChuoi.cauHoiConThieu.length > 0) {
    lyDoTuChoi.push('CON_CAU_HOI_TREO');
  }

  if (lyDoTuChoi.length > 0) {
    return { trangThai: TRANG_THAI_DUC.TU_CHOI_DUC, lyDoTuChoi, mucChuan: null };
  }

  // Kiểm tra bất biến Ngủ đêm: 0 ghi đè kết luận người đọc M-82
  const idMuc = chuoiSach(ketQuaChuoi.id) || `tdc-${maHsChot}-${crypto.createHash('sha1').update(chuanKhoa(tenHangSach)).digest('hex').slice(0, 8)}`;
  const banBoSungDuKien = {
    idCauHoi: idMuc,
    thucTheId: `bieu:${maHsChot}`,
    tenKhacBoSung: {
      ten: tenHangSach,
      ngon: dinhDangNgon(tenHangSach),
      lop: 'BO_TRO',
      nguon: `ngu-dem:${ngayDuc}`,
      canCu: toaDoGhim[0].id,
    },
    maThamChieu: maHsChot,
    toaDoGhim,
  };
  const batBien = kiemBatBienNguDem({ boSung: [banBoSungDuKien], thuMucLuat });
  if (!batBien.hopLe || batBien.soGhiDeKetLuan !== 0) {
    return {
      trangThai: TRANG_THAI_DUC.TU_CHOI_DUC,
      lyDoTuChoi: ['VI_PHAM_BAT_BIEN_NGU_DEM', ...(batBien.viPham || [])],
      mucChuan: null,
    };
  }

  const rVanTay = tinhVanTayLuat({ maHsChot, canCuCau: canCuDaGhim, taxMap, thuMucLuat });
  if (!rVanTay.ok) {
    return { trangThai: TRANG_THAI_DUC.TU_CHOI_DUC, lyDoTuChoi: [rVanTay.lyDo], mucChuan: null };
  }

  const laBoPhan = Boolean(ketQuaChuoi.laBoPhan);
  const loaiTruRieng = Array.isArray(ketQuaChuoi.cumLoaiTru) ? ketQuaChuoi.cumLoaiTru.map(chuoiSach).filter(Boolean) : [];
  const cumLoaiTru = laBoPhan
    ? [...new Set(loaiTruRieng)]
    : [...new Set([...CUM_LOAI_TRU_MAC_DINH, ...loaiTruRieng])];

  const cumDinhDanh = [...new Set([
    tenHangSach,
    tenBanChatVi,
    ...(Array.isArray(ketQuaChuoi.cumDinhDanh) ? ketQuaChuoi.cumDinhDanh : []),
  ].map(chuoiSach).filter((x) => x.length >= 2))];

  const mucChuan = {
    id: idMuc,
    khoaChuan: chuanKhoa(tenHangSach),
    tenHangGoc: tenHangSach,
    tenBanChatVi,
    cumDinhDanh,
    laBoPhan,
    cumLoaiTru,
    dieuKienBatBuoc: chuanHoaDieuKien(ketQuaChuoi.dieuKienBatBuoc),
    maHsChot,
    canCuCau: canCuDaGhim,
    vetKiemTra,
    vanTayLuat: rVanTay.vanTay,
    nguonChuoi: {
      soNhomUngVien,
      daDoiChieuDoiThu: true,
      daKiemVet: true,
    },
    ngayDuc,
  };

  return { trangThai: TRANG_THAI_DUC.DA_DUC_CHUAN, lyDoTuChoi: [], mucChuan };
}

function docSoTuChuoi(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = chuoiSach(v).replace(/,/g, '.');
  const m = /-?\d+(?:\.\d+)?/.exec(s);
  return m ? Number(m[0]) : null;
}

function kiemTraMotDieuKien(dk, giaTriVao) {
  if (giaTriVao === undefined || giaTriVao === null || String(giaTriVao).trim() === '') {
    return 'THIEU';
  }
  const op = dk.toanTu || 'eq';
  if (op === 'present') return 'DAT';

  if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
    const thuc = docSoTuChuoi(giaTriVao);
    const chuan = docSoTuChuoi(dk.giaTri);
    if (thuc === null || chuan === null) return 'LECH';
    if (op === 'gt') return thuc > chuan ? 'DAT' : 'LECH';
    if (op === 'gte') return thuc >= chuan ? 'DAT' : 'LECH';
    if (op === 'lt') return thuc < chuan ? 'DAT' : 'LECH';
    return thuc <= chuan ? 'DAT' : 'LECH';
  }

  const sVao = chuanKhoa(giaTriVao);
  if (op === 'in' || op === 'not_in') {
    const tap = Array.isArray(dk.giaTri) ? dk.giaTri.map(chuanKhoa) : [chuanKhoa(dk.giaTri)];
    const co = tap.includes(sVao);
    return (op === 'in' ? co : !co) ? 'DAT' : 'LECH';
  }

  const sChuan = chuanKhoa(dk.giaTri);
  if (op === 'neq') return sVao !== sChuan ? 'DAT' : 'LECH';
  return sVao === sChuan ? 'DAT' : 'LECH';
}

/**
 * Lời khách của lần tra này đã nói đúng dữ kiện đó chưa, xét bằng chính lời mô tả gốc của mục:
 * khách nhắc lại cả câu gốc, hoặc nhắc lại đúng đoạn đã làm căn cứ. Chỉ áp cho dữ kiện nguồn MO_TA.
 */
function loiKhachDaNoi(dk, muc, moTaNorm) {
  if (dk?.nguonDuKien !== NGUON_DU_KIEN.MO_TA) return false;
  if (chuaCumAnToan(moTaNorm, chuanKhoa(muc.khoaChuan))) return true;
  const t = chuanKhoa(dk.trich);
  if (t.length < 2 || !chuaCumAnToan(moTaNorm, t)) return false;
  return !['không', 'không phải', 'chưa', 'trừ'].some((phu) => chuaCumAnToan(moTaNorm, `${phu} ${t}`));
}

function timUngVienKhop(dauVaoNorm, khoMucChuan = []) {
  const ungVien = [];
  for (const muc of Array.isArray(khoMucChuan) ? khoMucChuan : []) {
    if (!muc || typeof muc !== 'object') continue;
    if (chuanKhoa(muc.khoaChuan) === dauVaoNorm) {
      ungVien.push({ muc, diem: 10000 + dauVaoNorm.length });
      continue;
    }
    const dsCum = [muc.khoaChuan, ...(Array.isArray(muc.cumDinhDanh) ? muc.cumDinhDanh : [])]
      .map(chuanKhoa)
      .filter((x) => x.length >= 2);
    let doDaiTotNhat = 0;
    for (const cum of dsCum) {
      if (chuaCumAnToan(dauVaoNorm, cum) && cum.length > doDaiTotNhat) {
        doDaiTotNhat = cum.length;
      }
    }
    if (doDaiTotNhat > 0) {
      ungVien.push({ muc, diem: doDaiTotNhat });
    }
  }
  ungVien.sort((a, b) => b.diem - a.diem);
  return ungVien.map((x) => x.muc);
}

function kiemTraHieuLucLuatSong(muc, tuyChon = {}) {
  const thuMucLuat = tuyChon.thuMucLuat;
  const taxMap = napTaxMap(tuyChon);
  const lyDo = [];

  const rVanTay = tinhVanTayLuat({
    maHsChot: muc.maHsChot,
    canCuCau: muc.canCuCau,
    taxMap,
    thuMucLuat,
  });
  if (!rVanTay.ok) {
    lyDo.push(rVanTay.lyDo);
  } else if (rVanTay.vanTay !== muc.vanTayLuat) {
    lyDo.push('VAN_TAY_LUAT_THAY_DOI');
  }

  for (const c of Array.isArray(muc.canCuCau) ? muc.canCuCau : []) {
    const idCau = chuoiSach(c?.idCau || c?.id || '');
    const r = ghim(idCau, String(c?.trich ?? ''), { thuMuc: thuMucLuat });
    if (!r.ok) lyDo.push(`GHIM_THAT_BAI:${idCau}:${r.lyDo || 'loi'}`);
  }

  if (!tuyChon.boQuaKiemVetSong && !thuMucLuat) {
    const khoaVet = khoaVanTayVet(muc.vetKiemTra);
    let hopLeVet;
    if (khoaVet !== null && CACHE_KIEM_VET_SONG.has(khoaVet)) {
      hopLeVet = CACHE_KIEM_VET_SONG.get(khoaVet);
    } else {
      const kqVet = kiemVet(muc.vetKiemTra);
      hopLeVet = Boolean(kqVet.dat && kqVet.sai === 0);
      if (khoaVet !== null) {
        luuCacheKiemVet(khoaVet, hopLeVet);
      }
    }
    if (!hopLeVet) {
      lyDo.push('KIEM_VET_SONG_KHONG_DAT');
    }
  }

  return { hopLe: lyDo.length === 0, lyDo };
}

/**
 * Tra cửa tắt đầu chuỗi từ kho mục chuẩn đã đúc.
 * Chỉ đi tắt khi khớp sản phẩm, không dính cụm loại trừ, đủ điều kiện bắt buộc và luật sống còn hiệu lực.
 */
function traCuaTatTuDienChuan(dauVao = {}, khoMucChuan = [], tuyChon = {}) {
  const input = typeof dauVao === 'string'
    ? { moTaKhach: dauVao }
    : (dauVao && typeof dauVao === 'object' ? dauVao : {});

  const moTa = chuoiSach(input.moTaKhach ?? input.tenHang ?? input.tenBanChatVi ?? '');
  const moTaNorm = chuanKhoa(moTa);
  if (moTaNorm.length < 2 || RE_PHI_HANG_HOA.test(moTa)) {
    return {
      trangThai: TRANG_THAI_TRA.KHONG_KHOP,
      boQuaChuoiTimKiemPhanBien: false,
    };
  }

  const ungVien = timUngVienKhop(moTaNorm, khoMucChuan);
  if (ungVien.length === 0) {
    return {
      trangThai: TRANG_THAI_TRA.KHONG_KHOP,
      boQuaChuoiTimKiemPhanBien: false,
    };
  }

  const thuocTinh = Object.assign(
    Object.create(null),
    input.thuocTinh && typeof input.thuocTinh === 'object' ? input.thuocTinh : {},
    input.facts && typeof input.facts === 'object' ? input.facts : {},
    input.thuocTinhDaXacMinh && typeof input.thuocTinhDaXacMinh === 'object' ? input.thuocTinhDaXacMinh : {}
  );

  let biChanLoaiTru = null;
  let biLechDieuKien = null;

  for (const muc of ungVien) {
    if (!muc.laBoPhan) {
      const khoaMucNorm = chuanKhoa(muc.khoaChuan || '');
      const danhSachLoaiTru = Array.isArray(muc.cumLoaiTru) && muc.cumLoaiTru.length > 0
        ? muc.cumLoaiTru
        : CUM_LOAI_TRU_MAC_DINH;
      const cumTrung = danhSachLoaiTru
        .map(chuanKhoa)
        .find((lt) => lt && !chuaCumAnToan(khoaMucNorm, lt) && chuaCumAnToan(moTaNorm, lt));
      if (cumTrung) {
        biChanLoaiTru ||= { idMuc: muc.id, cumLoaiTru: cumTrung };
        continue;
      }
    }

    const thieu = [];
    let lech = false;
    for (const dk of Array.isArray(muc.dieuKienBatBuoc) ? muc.dieuKienBatBuoc : []) {
      const khoaDk = typeof dk?.khoa === 'string' ? dk.khoa : '';
      const giaTriDk = khoaDk && Object.prototype.hasOwnProperty.call(thuocTinh, khoaDk)
        ? thuocTinh[khoaDk]
        : undefined;
      const kqDk = kiemTraMotDieuKien(dk, giaTriDk);
      if (kqDk === 'LECH') {
        lech = true;
        biLechDieuKien ||= { idMuc: muc.id, khoa: dk.khoa, giaTriVao: giaTriDk, kyVong: `${dk.toanTu}:${dk.giaTri}` };
        break;
      }
      if (kqDk === 'THIEU' && !loiKhachDaNoi(dk, muc, moTaNorm)) {
        thieu.push(dk);
      }
    }
    if (lech) continue;

    // Kiểm tra hiệu lực luật sống trước khi cho đi tắt hoặc đặt câu hỏi theo mục chuẩn.
    const hieuLuc = kiemTraHieuLucLuatSong(muc, tuyChon);
    if (!hieuLuc.hopLe) {
      return {
        trangThai: TRANG_THAI_TRA.HET_HIEU_LUC_LUAT,
        idMuc: muc.id,
        lyDo: hieuLuc.lyDo,
        boQuaChuoiTimKiemPhanBien: false,
      };
    }

    if (thieu.length > 0) {
      return {
        trangThai: TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN,
        idMuc: muc.id,
        tenBanChatVi: muc.tenBanChatVi,
        thuocTinhThieu: thieu.map((x) => x.khoa),
        cauHoiThieu: thieu.map((x) => ({
          khoa: x.khoa,
          toanTu: x.toanTu,
          giaTri: x.giaTri,
          noiDung: x.cauHoiVi || `Vui lòng cung cấp thông số "${x.khoa}" để đối chiếu điều kiện áp mã đã kiểm chứng.`,
          ...(x.idCau ? { idCau: x.idCau } : {}),
        })),
        canCuCau: muc.canCuCau,
        boQuaChuoiTimKiemPhanBien: false,
      };
    }

    return {
      trangThai: TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN,
      idMuc: muc.id,
      maHsChot: muc.maHsChot,
      tenBanChatVi: muc.tenBanChatVi,
      bacDaChungMinh: 8,
      kiemVetDat: true,
      boQuaChuoiTimKiemPhanBien: true,
      canCuCau: muc.canCuCau,
      vanTayLuat: muc.vanTayLuat,
    };
  }

  if (biLechDieuKien) {
    return {
      trangThai: TRANG_THAI_TRA.LECH_DIEU_KIEN,
      chiTiet: biLechDieuKien,
      boQuaChuoiTimKiemPhanBien: false,
    };
  }

  if (biChanLoaiTru) {
    return {
      trangThai: TRANG_THAI_TRA.BI_CHAN_LOAI_TRU,
      chiTiet: biChanLoaiTru,
      boQuaChuoiTimKiemPhanBien: false,
    };
  }

  return {
    trangThai: TRANG_THAI_TRA.KHONG_KHOP,
    boQuaChuoiTimKiemPhanBien: false,
  };
}

module.exports = {
  TRANG_THAI_DUC,
  TRANG_THAI_TRA,
  CUM_LOAI_TRU_MAC_DINH,
  NGUON_DU_KIEN,
  KHOA_NHOM_HANG,
  dungDieuKienTuVet,
  rutTenNgan,
  loiKhachDaNoi,
  chuaCumAnToan,
  chuanKhoa,
  tinhVanTayLuat,
  ducMucTuDienChuan,
  traCuaTatTuDienChuan,
};
