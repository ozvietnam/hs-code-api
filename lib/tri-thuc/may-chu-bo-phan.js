// lib/tri-thuc/may-chu-bo-phan.js — Mô-đun S2: Xét Chú giải 2 Phần XVI và đệ quy máy chủ bước B6 (ADR-0004).
//
// Tái sử dụng trực tiếp:
//   - lib/do-thi/chu-giai-2-phan-xvi.js (thứ tự LOAI_TRU_CHU_GIAI_1 -> 2a -> 2b -> 2c)
//   - lib/gir.js (nguồn duy nhất phát trích dẫn Quy tắc tổng quát kèm basis và evidence)
//   - lib/tri-thuc/ghim-toa-do.js (ghim nguyên văn câu luật từ data/luat-goc/)
//   - lib/tri-thuc/kiem-vet.js (kiểm tọa độ trích dẫn)
//   - lib/tri-thuc/goi-bac.js (nạp gói bậc tùy chọn khi mở rộng ứng viên)
//   - lib/hs-tree.js và lib/data.js (đọc cây biểu thuế và dòng 8 số thật)
//
// Thuần tất định: 0 LLM, 0 mạng, 0 ghi data/, 0 cờ viết hoa lạ, 0 ký tự phần trăm.
'use strict';

const {
  THU_TU_AP_DUNG,
  taiBangChuGiai2,
  xetChuGiai2PhanXVI,
} = require('../do-thi/chu-giai-2-phan-xvi');
const { khongDau } = require('../do-thi/tu-khoa');
const {
  BASIS,
  DISCLAIMER_VI,
  determineGir,
  normalizeRuleKey,
} = require('../gir');
const { taxData } = require('../data');
const hsTree = require('../hs-tree');
const { chu, ghim } = require('./ghim-toa-do');
const { kiemTrich } = require('./kiem-vet');
const { goiBac } = require('./goi-bac');

const CO_TRIEN_KHAI = 'hs_goi_bac_hang_phuc_hop';
const CAU_TRUC_BO_PHAN = 'BO_PHAN_PHU_THUOC_MAY_CHU';
const CAM_QUY_TAC_3 = Object.freeze(['3a', '3b', '3c']);

const RE_MA_THAM_CHIEU = /\b(\d{4}\.\d{2}(?:\.\d{2})?|\d{2}\.\d{2})\b/g;
const RE_DONG_CUA_MAY = /^(?:[- ]*)(?:loại khác,\s*)?(?:bộ phận(?:\s+và\s+phụ kiện)?(?:\s+khác)?\s+)?(?:của|dùng cho)\b.*?(?:phân\s+)?nhóm\s+(?:\d{4}\.\d{2}|\d{2}\.\d{2})/i;
const RE_TACH_LOAI_TRU = /\b(?:trừ|ngoài)\b/i;

let _chiMucThamChieuCache = null;

/**
 * Kiểm tra công tắc triển khai S2 (mặc định TẮT, chỉ đọc đúng khóa chữ thường).
 * Dùng Object.keys(env).includes(...) để an toàn cả trên Windows process.env không phân biệt hoa/thường.
 * @param {object} [env]
 * @returns {boolean}
 */
function dangBatHangPhucHop(env = process.env) {
  if (!env || typeof env !== 'object') return false;
  if (!Object.keys(env).includes(CO_TRIEN_KHAI)) return false;
  const gt = env[CO_TRIEN_KHAI];
  return /^(1|on|true)$/i.test(String(gt ?? '').trim());
}

/** Chỉ giữ chữ số của một mã HS. */
function chiChuSo(ma) {
  return String(ma ?? '').replace(/\D/g, '');
}

/** Chuẩn hóa chuỗi không dấu, chữ thường để đối chiếu tất định. */
function chuanVanBan(s) {
  return khongDau(String(s || '')).trim();
}

/** Ghim một câu luật nguyên văn qua lib/tri-thuc/ghim-toa-do.js (luôn bảo đảm ghim().ok === true). */
function ghimTrichDan(idCau, doanTrich = null) {
  if (!idCau || typeof idCau !== 'string') return null;
  const goc = chu(idCau);
  if (!goc) return null;
  const chuCanGhim = doanTrich != null && String(doanTrich).trim() ? String(doanTrich) : goc;
  let kq = ghim(idCau, chuCanGhim);
  if (!kq || !kq.ok) kq = ghim(idCau, goc);
  if (!kq || !kq.ok) return null;
  return {
    idCau,
    nguyenVan: kq.nguyenVan,
    tu: kq.tu,
    den: kq.den,
  };
}

/** Gom và khử trùng danh sách trích dẫn đã ghim tọa độ. */
function gopTrichDanGhim(dsYeuCau = []) {
  const ra = [];
  const thay = new Set();
  for (const muc of dsYeuCau) {
    if (!muc) continue;
    const idCau = typeof muc === 'string' ? muc : muc.idCau;
    const doanTrich = typeof muc === 'string' ? null : (muc.nguyenVan ?? muc.doanTrich ?? null);
    if (!idCau || thay.has(idCau)) continue;
    const daGhim = ghimTrichDan(idCau, doanTrich);
    if (!daGhim) continue;
    thay.add(idCau);
    ra.push(daGhim);
  }
  return ra;
}

/**
 * Phát trích dẫn Quy tắc tổng quát đi qua lib/gir.js#determineGir kèm basis RULE_TABLE
 * và bằng chứng tọa độ đã ghim nguyên văn. Tôn trọng tuyệt đối danh sách camVienDan.
 */
function phatGirChuan(dsQuyTac, {
  camVienDan = [],
  decidedHs = null,
  group = 's2-luat-tat-dinh',
  trichDan = [],
} = {}) {
  const tapCam = new Set((camVienDan || []).map((k) => normalizeRuleKey(k)).filter(Boolean));
  const daPhat = new Set();
  const determinations = [];
  let disclaimer = DISCLAIMER_VI;

  for (const muc of dsQuyTac || []) {
    const rawKey = typeof muc === 'string' ? muc : muc?.ruleKey;
    const key = normalizeRuleKey(rawKey);
    if (!key || tapCam.has(key) || daPhat.has(key)) continue;
    daPhat.add(key);

    const idCauChinh = (typeof muc === 'object' && muc.idCau) ? muc.idCau : `gir:${key}`;
    const lyDo = (typeof muc === 'object' && muc.reasonVi)
      ? muc.reasonVi
      : 'Áp dụng quy tắc phân loại tất định theo văn bản luật gốc đã ghim nguyên văn.';
    const trichLienQuan = (typeof muc === 'object' && Array.isArray(muc.trichDan) && muc.trichDan.length)
      ? muc.trichDan
      : trichDan.filter((t) => t.idCau === idCauChinh || t.idCau.startsWith('phan:') || t.idCau.startsWith('bieu:'));

    const kq = determineGir({
      resolver: {
        status: 'RESOLVED',
        gir: key,
        tableVerified: true,
        group,
        decidedHs: decidedHs || null,
        reasonVi: lyDo,
        trace: [{
          ruleId: idCauChinh,
          source: 'data/luat-goc/',
        }],
      },
    });
    if (kq?.disclaimer) disclaimer = kq.disclaimer;
    const det = (kq?.determinations || [])[0];
    if (!det) continue;
    determinations.push({
      ...det,
      basis: BASIS.RULE_TABLE,
      evidence: {
        ...(det.evidence || {}),
        idCau: idCauChinh,
        trichDan: trichLienQuan.slice(0, 6).map((t) => ({
          idCau: t.idCau,
          tu: t.tu,
          den: t.den,
        })),
      },
    });
  }

  return { determinations, disclaimer };
}

/** Dựng câu hỏi dừng hỏi chuẩn khi mã dự kiến bị chặn bởi rào camMa8. */
function taoCauHoiBiChanCamMa8(maBiChan, nhom4, ungVienConLai = []) {
  const dsLoc = (ungVienConLai || []).filter((m) => chiChuSo(m) !== chiChuSo(maBiChan));
  return {
    khoa: 'xacMinhLaiMaBiChan',
    noiDung: `Mã dự kiến ${maBiChan} nằm trong danh sách bị chặn (camMa8); cần bổ sung dữ kiện kỹ thuật để đối chiếu sang nhánh hợp lệ khác${nhom4 ? ` thuộc nhóm ${nhom4}` : ''}.`,
    luaChon: dsLoc.length
      ? dsLoc.map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`)
      : ['Bổ sung thông số kỹ thuật / công dụng để xác định dòng 8 số hợp lệ khác'],
    dieuKienLuat: `Rào camMa8 chặn chốt mã ${maBiChan}; cấm tự chọn mã bị chặn hoặc đoán mã thay thế khi chưa đủ căn cứ biểu thuế.`,
    batBuoc: true,
  };
}

/**
 * Bảo đảm mọi bất biến cứng đầu ra cho cả hai mô-đun S2:
 *   1) trangThai === 'CHOT' -> ma8 bắt buộc là mã 8 số hợp lệ khác null; nếu không thì hạ về DUNG_HOI + cauHoi.
 *   2) trangThai === 'DUNG_HOI' -> ma8 === null và cauHoi luôn có đủ { khoa, dieuKienLuat }.
 *   3) Mọi evidence.idCau trong gir.determinations đều được ghim đầy đủ vào trichDan[].
 */
function baoDamBatBienKetQua(ketQua) {
  if (!ketQua || typeof ketQua !== 'object') return ketQua;
  const kq = { ...ketQua };

  // 1) Đồng bộ trichDan[] với mọi evidence.idCau mà gir.determinations dẫn chiếu
  const dsTrich = Array.isArray(kq.trichDan) ? [...kq.trichDan] : [];
  const daCoId = new Set(dsTrich.map((t) => t.idCau));
  for (const det of kq.gir?.determinations || []) {
    const idCau = det?.evidence?.idCau;
    if (idCau && !daCoId.has(idCau)) {
      const daGhim = ghimTrichDan(idCau);
      if (daGhim) {
        dsTrich.push(daGhim);
        daCoId.add(idCau);
      }
    }
  }
  kq.trichDan = dsTrich;

  // 2) Bất biến CHOT <-> ma8 hợp lệ 8 số
  const ma8HopLe = typeof kq.ma8 === 'string' && /^\d{8}$/.test(kq.ma8) && Boolean(taxData[kq.ma8]);
  if (kq.trangThai === 'CHOT' && !ma8HopLe) {
    kq.trangThai = 'DUNG_HOI';
    kq.ma8 = null;
    if (!kq.cauHoi || !kq.cauHoi.khoa || !kq.cauHoi.dieuKienLuat) {
      const capDich = kq.phanNhom6 || kq.nhom4 || null;
      const dsUv = Array.isArray(kq.ungVienMa8) ? kq.ungVienMa8.slice(0, 6) : [];
      kq.cauHoi = {
        khoa: capDich ? `chiTietDong8_${capDich}` : 'thieuThongTinHangHoa',
        noiDung: capDich
          ? `Cần bổ sung dữ kiện kỹ thuật để tách xuống dòng 8 số trong ${kq.phanNhom6 ? `phân nhóm ${kq.phanNhom6}` : `nhóm ${kq.nhom4}`}.`
          : 'Thiếu thông tin tên hàng, chất liệu, công dụng hoặc thông số kỹ thuật để xác định nhóm và dòng 8 số.',
        luaChon: dsUv.map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`),
        dieuKienLuat: capDich
          ? `Đã xác định bậc ${kq.phanNhom6 ? '6 số' : '4 số'} (${capDich}) nhưng còn nhiều dòng 8 số anh em; theo Quy tắc 6 phải dừng hỏi dữ kiện phân nhánh, cấm đoán mã 8 số.`
          : 'Theo Quy tắc 1 và ADR-0004, không đủ dữ kiện nhận diện hàng hóa phải dừng hỏi, cấm chốt mù.',
        batBuoc: true,
      };
    }
  }

  // 3) Bất biến DUNG_HOI -> ma8 === null, cauHoi khác null đủ khoa + dieuKienLuat, đồng bộ truyVetMayChu
  if (kq.trangThai === 'DUNG_HOI') {
    kq.ma8 = null;
    if (!kq.cauHoi || !kq.cauHoi.khoa || !kq.cauHoi.dieuKienLuat) {
      kq.cauHoi = {
        khoa: kq.cauHoi?.khoa || 'thieuDuKienPhanLoai',
        noiDung: kq.cauHoi?.noiDung || 'Cần bổ sung dữ kiện kỹ thuật theo điều kiện biểu thuế trước khi chốt mã 8 số.',
        luaChon: Array.isArray(kq.cauHoi?.luaChon) ? kq.cauHoi.luaChon : [],
        dieuKienLuat: kq.cauHoi?.dieuKienLuat || 'Thiếu dữ kiện bắt buộc theo biểu thuế và ADR-0004; bắt buộc dừng hỏi, không đoán mã 8 số.',
        batBuoc: true,
      };
    }
    if (kq.truyVetMayChu && kq.truyVetMayChu.trangThai === 'CHOT') {
      kq.truyVetMayChu = {
        ...kq.truyVetMayChu,
        trangThai: 'DUNG_HOI',
        cauHoi: kq.cauHoi,
      };
    }
  }

  kq.kiemTraTrichDan = kq.trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan }));
  return kq;
}

/** Đọc chỉ mục toàn bộ dòng 8 số tham chiếu máy chủ ("Của ... phân nhóm/nhóm X", "Loại khác, của ...") từ data/tax.json. */
function chiMucThamChieuMayChu() {
  if (_chiMucThamChieuCache) return _chiMucThamChieuCache;
  const theoNhom4 = new Map();
  const theoPn6 = new Map();
  for (const ma8 of Object.keys(taxData).sort()) {
    if (!/^\d{8}$/.test(ma8)) continue;
    const vn = String(taxData[ma8]?.vn || '');
    const vnTichCuc = vn.split(RE_TACH_LOAI_TRU)[0];
    if (!RE_DONG_CUA_MAY.test(vnTichCuc)) continue;
    const dsMa = [];
    for (const m of vnTichCuc.matchAll(RE_MA_THAM_CHIEU)) {
      const so = chiChuSo(m[1]);
      if ((so.length === 4 || so.length === 6 || so.length === 8) && !dsMa.includes(so)) dsMa.push(so);
    }
    if (!dsMa.length) continue;
    const nhom4 = ma8.slice(0, 4);
    const pn6 = ma8.slice(0, 6);
    const anhEmLoaiKhac = hsTree
      .siblingsOf(ma8)
      .filter((s) => s && s.cap === 8 && s.loaiKhacTran)
      .map((s) => s.id)
      .sort();
    const banGhi = { ma8, nhom4, pn6, vn, maMayChuDich: dsMa, anhEmLoaiKhac };
    if (!theoNhom4.has(nhom4)) theoNhom4.set(nhom4, []);
    theoNhom4.get(nhom4).push(banGhi);
    if (!theoPn6.has(pn6)) theoPn6.set(pn6, []);
    theoPn6.get(pn6).push(banGhi);
  }
  _chiMucThamChieuCache = { theoNhom4, theoPn6 };
  return _chiMucThamChieuCache;
}

/**
 * Tìm danh sách dòng 8 số tham chiếu máy chủ thuộc một nhóm/phân nhóm bộ phận.
 * Nếu đã truyền maMayChuLoc mà không có dòng nào khớp -> trả [] (KHÔNG đổ toàn bộ dòng nhóm khác).
 * @param {string} maBoPhan mã 4 số hoặc 6 số của nhóm/phân nhóm bộ phận
 * @param {string|null} [maMayChuLoc] mã 4/6/8 số của máy chủ để lọc đúng dòng tham chiếu liên quan
 */
function timDongThamChieuMayChu(maBoPhan, maMayChuLoc = null) {
  const so = chiChuSo(maBoPhan);
  if (so.length < 4) return [];
  const cm = chiMucThamChieuMayChu();
  const danhSach = so.length >= 6
    ? (cm.theoPn6.get(so.slice(0, 6)) || [])
    : (cm.theoNhom4.get(so.slice(0, 4)) || []);
  const loc = chiChuSo(maMayChuLoc);
  if (!loc) return danhSach;
  return danhSach.filter((d) => d.maMayChuDich.some((x) => x.startsWith(loc) || loc.startsWith(x)));
}

/** Rút đặc tính boolean/vật liệu từ dauVao cho xetChuGiai2PhanXVI. */
function rutDacTinhChoCg2(dauVao = {}) {
  const boSung = {
    ...(dauVao.duKienBoSung || {}),
    ...(dauVao.mayChu?.duKien || {}),
  };
  const dacTinh = { ...boSung };
  if (dauVao.vatLieu && !dacTinh.vatLieu && !dacTinh.chatLieu) {
    dacTinh.vatLieu = dauVao.vatLieu;
  }
  const tenVaMoTa = chuanVanBan(`${dauVao.tenHang || ''} ${dauVao.moTa || ''}`);
  if (dacTinh.boPhanCongDungChung == null && /cong dung chung/.test(tenVaMoTa)) {
    dacTinh.boPhanCongDungChung = true;
  }
  if (Array.isArray(dauVao.thanhPhan)) {
    const tpCongDungChung = dauVao.thanhPhan.find((x) => x && x.vaiTro === 'BO_PHAN_CONG_DUNG_CHUNG');
    if (tpCongDungChung) dacTinh.boPhanCongDungChung = true;
  }
  return dacTinh;
}

/** Rút danh sách nhóm máy mẹ từ dauVao.mayChu. */
function rutNhomMayMe(dauVao = {}) {
  const mc = dauVao.mayChu || {};
  const nhom = [];
  const them = (v) => {
    const so = chiChuSo(v);
    if (so.length >= 4 && !nhom.includes(so.slice(0, 4))) nhom.push(so.slice(0, 4));
  };
  if (Array.isArray(mc.nhom)) mc.nhom.forEach(them);
  else them(mc.nhom);
  them(mc.phanNhom);
  them(mc.ma8);
  return nhom;
}

/** Chuẩn hóa tên chủ thể cho một số cách gọi thương mại của nhóm 2(a) trước khi gọi xetChuGiai2PhanXVI. */
function tenBoSungCho2a(tenHang = '', moTa = '') {
  const norm = chuanVanBan(tenHang);
  const moTaNorm = chuanVanBan(moTa);
  const ketQua = [];
  const khongPhaiBoPhanQuat = !/^(?:canh quat|vo quat|luoi quat|khung quat|bo phan quat|truc quat)/.test(norm);
  if (khongPhaiBoPhanQuat && (/^quat\b/.test(norm) || /^quat\s+(?:giai nhiet|dien|lam mat|thoi|thong gio|cong nghiep)/.test(moTaNorm))) {
    ketQua.push(`quạt làm mát ${tenHang}`);
  }
  return ketQua;
}

/**
 * Chạy Chú giải 2 Phần XVI theo đúng thứ tự bắt buộc:
 *   LOAI_TRU_CHU_GIAI_1 -> 2a_DINH_DANH_RIENG -> 2b_BO_PHAN_CHUYEN_DUNG -> 2c_BO_PHAN_CON_LAI
 */
function chayChuGiai2TheoThuTu(dauVao = {}) {
  const mayMe = dauVao.mayChu?.ten || '';
  const dsNhomMayMe = rutNhomMayMe(dauVao);
  const nhomMayMe = dsNhomMayMe.length > 1 ? dsNhomMayMe : (dsNhomMayMe[0] || null);
  const dacTinh = rutDacTinhChoCg2(dauVao);

  const kqChinh = xetChuGiai2PhanXVI({
    tenHang: dauVao.tenHang || '',
    mayMe,
    nhomMayMe,
    dacTinh,
  });

  if (kqChinh.buocDung === THU_TU_AP_DUNG[0]) return kqChinh;
  if (kqChinh.buocDung === THU_TU_AP_DUNG[1]) return kqChinh;

  const cacTenThu = [];
  for (const tp of Array.isArray(dauVao.thanhPhan) ? dauVao.thanhPhan : []) {
    if (tp && !tp.laBaoBi && tp.ten) cacTenThu.push(tp.ten);
  }
  cacTenThu.push(...tenBoSungCho2a(dauVao.tenHang, dauVao.moTa));

  for (const tenThu of cacTenThu) {
    const kqThu = xetChuGiai2PhanXVI({
      tenHang: tenThu,
      mayMe,
      nhomMayMe,
      dacTinh,
    });
    if (kqThu.buocDung === THU_TU_AP_DUNG[0] || kqThu.buocDung === THU_TU_AP_DUNG[1]) {
      return kqThu;
    }
  }

  const bang = taiBangChuGiai2();
  const tap2a = new Set((bang.nhom2aDinhDanhRieng || []).map((m) => m.nhom));
  const tp2a = (Array.isArray(dauVao.thanhPhan) ? dauVao.thanhPhan : []).find(
    (tp) => tp && !tp.laBaoBi && tp.vaiTro === 'BO_PHAN_DINH_DANH_RIENG' && tap2a.has(chiChuSo(tp.nhomDuKien).slice(0, 4)),
  );
  if (tp2a) {
    const ma2a = chiChuSo(tp2a.nhomDuKien).slice(0, 4);
    return {
      ...kqChinh,
      trangThai: 'CHOT',
      nhomKetQua: ma2a,
      buocDung: THU_TU_AP_DUNG[1],
      quyTac: 'Chú giải 2(a) Phần XVI',
      lyDo: `Bộ phận được định danh riêng tại nhóm ${ma2a} theo Chú giải 2(a) Phần XVI (thắng nhóm bộ phận 2(b)).`,
      ungVien: [ma2a],
      cauHoi: null,
    };
  }

  return kqChinh;
}

/** Kiểm tra dữ liệu đầu vào có nêu vật liệu thuộc Phần XV (kim loại cơ bản) hay không. */
function coVatLieuPhanXV(dauVao = {}) {
  const s = chuanVanBan(`${dauVao.vatLieu || ''} ${(dauVao.thanhPhan || []).map((x) => x?.vatLieu || '').join(' ')} ${dauVao.tenHang || ''}`);
  return /\b(?:thep|sat|gang|nhom|dong|inox|kim loai)\b/.test(s);
}

/** Đọc dữ kiện boolean từ nguồn theo danh sách khóa ưu tiên. */
function docBoolean(nguon, dsKhoa) {
  for (const k of dsKhoa) {
    if (typeof nguon[k] === 'boolean') return nguon[k];
  }
  return null;
}

/**
 * Phân tích công suất số học (kW hoặc W) từ văn bản không dấu để so với ngưỡng 125 kW.
 * Trả true nếu <= 125 kW, false nếu > 125 kW, null nếu không tìm thấy số đo rõ ràng.
 */
function docNguongCongSuat125kW(vanBan) {
  if (/khong qua 125\s*kw|<=?\s*125\s*kw/.test(vanBan)) return true;
  if (/(?:tren|lon hon|>)\s*125\s*kw/.test(vanBan)) return false;
  const mKw = vanBan.match(/\b(\d+(?:[.,]\d+)?)\s*kw\b/);
  if (mKw) {
    const so = Number(mKw[1].replace(',', '.'));
    if (Number.isFinite(so) && so > 0) return so <= 125;
  }
  const mW = vanBan.match(/\b(\d+(?:[.,]\d+)?)\s*w\b/);
  if (mW) {
    const so = Number(mW[1].replace(',', '.'));
    if (Number.isFinite(so) && so > 0) return so <= 125000;
  }
  return null;
}

/**
 * Phân loại xuống cấp 6 và 8 số cho nhóm 8414 (quạt công nghiệp / quạt giải nhiệt) theo biểu thuế thật.
 */
function phanLoaiQuat8414(dauVao = {}) {
  const vanBan = chuanVanBan(`${dauVao.tenHang || ''} ${dauVao.moTa || ''}`);
  const dk = { ...(dauVao.duKienBoSung || {}), ...(dauVao.mayChu?.duKien || {}) };

  const laQuatGiaDung = /\b(?:quat ban|quat san|quat tuong|quat tran|quat cay|quat mai)\b/.test(vanBan);
  if (laQuatGiaDung) {
    return {
      trangThai: 'DUNG_HOI',
      nhom4: '8414',
      phanNhom6: '841451',
      ma8: null,
      ungVienMa8: ['84145110', '84145191', '84145199'].filter((m) => Boolean(taxData[m])),
      cauHoi: {
        khoa: 'loaiQuat841451',
        noiDung: 'Quạt gia dụng thuộc phân nhóm 8414.51 là quạt bàn/quạt hộp hay loại khác có lưới bảo vệ?',
        luaChon: ['Quạt bàn / quạt hộp (8414.51.10)', 'Loại khác có lưới bảo vệ (8414.51.91)', 'Loại khác không lưới bảo vệ (8414.51.99)'],
        dieuKienLuat: 'Phân nhóm 8414.51 tách dòng 8 số theo kiểu quạt bàn/hộp và có lưới bảo vệ hay không.',
        batBuoc: true,
      },
      trichThem: ['bieu:84145110', 'bieu:84145191'],
    };
  }

  const phanNhom6 = '841459';
  const ungVienChuan = ['84145941', '84145949', '84145991', '84145999'].filter((m) => Boolean(taxData[m]));

  let congSuatKhongQua125kW = docBoolean(dk, ['congSuatKhongQua125kW', 'congSuatNhoHonBang125kW']);
  if (congSuatKhongQua125kW === null) congSuatKhongQua125kW = docNguongCongSuat125kW(vanBan);

  let coLuoiBaoVe = docBoolean(dk, ['coLuoiBaoVe']);
  if (coLuoiBaoVe === null) {
    if (/khong co luoi bao ve|khong luoi bao ve/.test(vanBan)) coLuoiBaoVe = false;
    else if (/co luoi bao ve/.test(vanBan)) coLuoiBaoVe = true;
  }

  let phongNoHamLo = docBoolean(dk, ['phongNoHamLo']);
  if (phongNoHamLo === null) {
    if (/khong phai quat phong no|khong phong no/.test(vanBan)) phongNoHamLo = false;
    else if (/phong no.*ham lo|ham lo/.test(vanBan)) phongNoHamLo = true;
  }

  const laLamMatViXuLy = dk.lamMatViXuLy === true
    || /lam mat bo vi xu ly|lam mat cpu|thiet bi vien thong/.test(vanBan);
  const laMayThoiKhi = dk.laMayThoiKhi === true
    || /^may thoi khi\b/.test(chuanVanBan(dauVao.tenHang || ''));

  if (laLamMatViXuLy && congSuatKhongQua125kW === true && taxData['84145910']) {
    return {
      trangThai: 'CHOT',
      nhom4: '8414',
      phanNhom6,
      ma8: '84145910',
      ungVienMa8: ['84145910', ...ungVienChuan],
      cauHoi: null,
      trichThem: ['nhom:8414:ct:14', 'bieu:84145910'],
    };
  }

  if (laMayThoiKhi && congSuatKhongQua125kW !== null) {
    const ma8 = congSuatKhongQua125kW ? '84145930' : '84145950';
    return {
      trangThai: 'CHOT',
      nhom4: '8414',
      phanNhom6,
      ma8,
      ungVienMa8: ['84145930', '84145950'],
      cauHoi: null,
      trichThem: ['nhom:8414:ct:14', `bieu:${ma8}`],
    };
  }

  if (phongNoHamLo === true && congSuatKhongQua125kW !== null) {
    const ma8 = congSuatKhongQua125kW ? '84145920' : '84145992';
    return {
      trangThai: 'CHOT',
      nhom4: '8414',
      phanNhom6,
      ma8,
      ungVienMa8: ['84145920', '84145992'],
      cauHoi: null,
      trichThem: ['nhom:8414:ct:14', `bieu:${ma8}`],
    };
  }

  if (congSuatKhongQua125kW === null || coLuoiBaoVe === null) {
    const thieuCongSuat = congSuatKhongQua125kW === null;
    return {
      trangThai: 'DUNG_HOI',
      nhom4: '8414',
      phanNhom6,
      ma8: null,
      ungVienMa8: ungVienChuan,
      cauHoi: {
        khoa: thieuCongSuat ? 'congSuatKhongQua125kW' : 'coLuoiBaoVe',
        noiDung: thieuCongSuat
          ? 'Quạt thuộc phân nhóm 8414.59 có công suất không quá 125 kW hay trên 125 kW, và có lưới bảo vệ không?'
          : 'Quạt thuộc phân nhóm 8414.59 có lưới bảo vệ hay không có lưới bảo vệ?',
        luaChon: [
          'Công suất không quá 125 kW, có lưới bảo vệ (8414.59.41)',
          'Công suất không quá 125 kW, không có lưới bảo vệ (8414.59.49)',
          'Công suất trên 125 kW, có lưới bảo vệ (8414.59.91)',
          'Công suất trên 125 kW, không có lưới bảo vệ (8414.59.99)',
        ],
        dieuKienLuat: 'Phân nhóm 8414.59 tách bậc 8 số theo ngưỡng công suất 125 kW và tiêu chí có/không có lưới bảo vệ.',
        batBuoc: true,
      },
      trichThem: ['nhom:8414:ct:14', 'bieu:84145949', 'bieu:84145999'],
    };
  }

  const ma8 = congSuatKhongQua125kW
    ? (coLuoiBaoVe ? '84145941' : '84145949')
    : (coLuoiBaoVe ? '84145991' : '84145999');

  return {
    trangThai: 'CHOT',
    nhom4: '8414',
    phanNhom6,
    ma8,
    ungVienMa8: ungVienChuan,
    cauHoi: null,
    trichThem: ['nhom:8414:ct:14', 'bieu:84145949', 'bieu:84145999'],
  };
}

/** Kiểm tra một dòng bộ phận có phủ TRỌN mọi dòng 8 số thật của phân nhóm 6 số pnMayChu hay không. */
function dongPhuTronPhanNhomMayChu(dong, pnMayChu) {
  if (!dong || !pnMayChu || pnMayChu.length !== 6) return false;
  if (dong.maMayChuDich.includes(pnMayChu)) return true;
  if (dong.maMayChuDich.some((x) => x.length === 4 && pnMayChu.startsWith(x))) return true;
  const dsLaPn = Object.keys(taxData).filter((k) => /^\d{8}$/.test(k) && k.startsWith(pnMayChu));
  if (!dsLaPn.length) return false;
  return dsLaPn.every((la) => dong.maMayChuDich.some((x) => la === x || la.startsWith(x)));
}

/** Kiểm tra một dòng bộ phận có phủ TRỌN mã máy chủ loc (4/6/8 số) hay không. */
function dongPhuTronMaMayChu(dong, loc) {
  if (!dong || !loc) return false;
  if (dong.maMayChuDich.includes(loc)) return true;
  if (dong.maMayChuDich.some((x) => x.length <= loc.length && loc.startsWith(x))) return true;
  if (loc.length === 6) return dongPhuTronPhanNhomMayChu(dong, loc);
  return false;
}

/** Gom ứng viên 8 số từ danh sách dòng tham chiếu (chỉ thêm "Loại khác" anh em khi dòng tham chiếu chưa phủ trọn loc). */
function gomUngVienBoPhan(dongThamChieu = [], maMayChuLoc = '') {
  const loc = chiChuSo(maMayChuLoc);
  const ra = [];
  for (const d of dongThamChieu) {
    if (!ra.includes(d.ma8)) ra.push(d.ma8);
    if (!loc || !dongPhuTronMaMayChu(d, loc)) {
      for (const lk of d.anhEmLoaiKhac || []) {
        if (!ra.includes(lk)) ra.push(lk);
      }
    }
  }
  return ra.sort();
}

/**
 * Đệ quy phân loại máy chủ tới đúng mức X cho các dòng bộ phận tham chiếu máy chủ.
 * @param {object} mayChu thông tin máy chủ { ten, nhom, phanNhom, ma8, duKien }
 * @param {Array} dongThamChieu các dòng 8 số tham chiếu máy chủ đã lọc
 * @param {object} [dauVao] đầu vào đầy đủ (để đọc thêm duKienBoSung)
 */
function phanLoaiMayChuMucX(mayChu = {}, dongThamChieu = [], dauVao = {}) {
  const duKien = {
    ...(dauVao.duKienBoSung || {}),
    ...(mayChu?.duKien || {}),
  };
  const nhomMayChu = chiChuSo(mayChu?.nhom || mayChu?.phanNhom || mayChu?.ma8).slice(0, 4) || null;
  const pnMayChu = chiChuSo(mayChu?.phanNhom || mayChu?.ma8).slice(0, 6) || null;
  const maMayChuTrucTiep = chiChuSo(mayChu?.ma8);
  const maMayChuLoc = maMayChuTrucTiep || pnMayChu || nhomMayChu || '';
  const tapPn6 = new Set(dongThamChieu.map((d) => d.pn6));

  const ungVienMayChuMucX = [];
  for (const d of dongThamChieu) {
    for (const m of d.maMayChuDich) {
      if (!ungVienMayChuMucX.includes(m)) ungVienMayChuMucX.push(m);
    }
  }
  ungVienMayChuMucX.sort();

  const ungVienBoPhan = gomUngVienBoPhan(dongThamChieu, maMayChuLoc);

  // 1) Nếu người khai đã cung cấp mã 8 số máy chủ trực tiếp
  if (maMayChuTrucTiep.length === 8 && taxData[maMayChuTrucTiep]) {
    const cacDongKhop8 = dongThamChieu.filter((d) =>
      d.maMayChuDich.some((x) => maMayChuTrucTiep === x || maMayChuTrucTiep.startsWith(x)));
    if (cacDongKhop8.length === 1) {
      return {
        nhomMayChu,
        phanNhomMayChu: maMayChuTrucTiep.slice(0, 6),
        maMayChuMucX: maMayChuTrucTiep,
        ungVienMayChuMucX,
        ungVienBoPhan,
        trangThai: 'CHOT',
        maBoPhan8: cacDongKhop8[0].ma8,
        cauHoi: null,
        trichMayChu: [`bieu:${maMayChuTrucTiep}`],
      };
    }
  }

  // 2) Nếu mã phân nhóm 6 số máy chủ được cung cấp: CHỈ chốt khi một dòng duy nhất PHỦ TRỌN phân nhóm 6 số đó
  if (pnMayChu && pnMayChu.length === 6 && tapPn6.size === 1) {
    const cacDongKhopPn = dongThamChieu.filter((d) =>
      d.maMayChuDich.some((x) => x === pnMayChu || x.startsWith(pnMayChu) || pnMayChu.startsWith(x)));
    if (cacDongKhopPn.length === 1 && dongPhuTronPhanNhomMayChu(cacDongKhopPn[0], pnMayChu)) {
      const dong = cacDongKhopPn[0];
      const maDich = dong.maMayChuDich.find((x) => x === pnMayChu || x.startsWith(pnMayChu) || pnMayChu.startsWith(x)) || pnMayChu;
      return {
        nhomMayChu: nhomMayChu || pnMayChu.slice(0, 4),
        phanNhomMayChu: pnMayChu,
        maMayChuMucX: maDich,
        ungVienMayChuMucX,
        ungVienBoPhan,
        trangThai: 'CHOT',
        maBoPhan8: dong.ma8,
        cauHoi: null,
        trichMayChu: [chu(`bieu:${maDich}`) ? `bieu:${maDich}` : `bieu:${pnMayChu}`],
      };
    }
  }

  // 3) Nhánh đệ quy cho thang máy / vận thăng 8428.10: CHỈ bật khi đã xác định thuộc 8428.10 (hoặc duy nhất 8431.31 + tên thang máy/vận thăng)
  const vanBanMay = chuanVanBan(`${mayChu?.ten || ''} ${dauVao.moTa || ''}`);
  const la842810 = pnMayChu === '842810'
    || (tapPn6.size === 1 && tapPn6.has('843131') && /\b(?:thang may|van thang|toi nang|thang cuon|lift|skip hoist)\b/.test(vanBanMay));
  if (la842810) {
    const laToiGau = docBoolean(duKien, ['kieuGauNang', 'skipHoist']) === true
      || /\b(?:toi nang kieu gau|thung kip|skip hoist)\b/.test(vanBanMay);
    const laThangCuon = docBoolean(duKien, ['laThangCuon']) === true
      || /\b(?:thang cuon|bang chuyen cho nguoi)\b/.test(vanBanMay);

    if (laToiGau) {
      const dongKhop = dongThamChieu.find((d) => d.maMayChuDich.includes('84281040'));
      return {
        nhomMayChu: '8428',
        phanNhomMayChu: '842810',
        maMayChuMucX: '84281040',
        ungVienMayChuMucX,
        ungVienBoPhan,
        trangThai: 'CHOT',
        maBoPhan8: dongKhop?.ma8 || '84313110',
        cauHoi: null,
        trichMayChu: ['bieu:84281040', 'bieu:84281031', 'bieu:84281039'],
      };
    }
    if (laThangCuon) {
      const dongKhop = dongThamChieu.find((d) => d.maMayChuDich.includes('84284000'));
      return {
        nhomMayChu: '8428',
        phanNhomMayChu: '842840',
        maMayChuMucX: '84284000',
        ungVienMayChuMucX,
        ungVienBoPhan,
        trangThai: 'CHOT',
        maBoPhan8: dongKhop?.ma8 || '84313120',
        cauHoi: null,
        trichMayChu: ['bieu:84284000'],
      };
    }

    const choNguoi = docBoolean(duKien, ['choNguoi', 'mayChu_choNguoi']);
    if (choNguoi === true) {
      const dongKhop = dongThamChieu.find((d) => d.maMayChuDich.includes('84281031'));
      return {
        nhomMayChu: '8428',
        phanNhomMayChu: '842810',
        maMayChuMucX: '84281031',
        ungVienMayChuMucX,
        ungVienBoPhan,
        trangThai: 'CHOT',
        maBoPhan8: dongKhop?.ma8 || '84313120',
        cauHoi: null,
        trichMayChu: ['bieu:84281031', 'bieu:84281039'],
      };
    }
    if (choNguoi === false) {
      const dongKhop = dongThamChieu.find((d) => d.maMayChuDich.includes('84281039'));
      return {
        nhomMayChu: '8428',
        phanNhomMayChu: '842810',
        maMayChuMucX: '84281039',
        ungVienMayChuMucX,
        ungVienBoPhan,
        trangThai: 'CHOT',
        maBoPhan8: dongKhop?.ma8 || '84313110',
        cauHoi: null,
        trichMayChu: ['bieu:84281031', 'bieu:84281039'],
      };
    }

    const cauHoi = {
      khoa: 'mayChu_choNguoi',
      noiDung: `${mayChu?.ten || 'Vận thăng nâng'} (máy chủ nhóm 8428.10) được thiết kế để chở người hay chở hàng/loại khác?`,
      luaChon: [
        'Để chở người (máy chủ 8428.10.31 -> bộ phận 8431.31.20)',
        'Chở hàng / loại khác không chở người (máy chủ 8428.10.39 hoặc 8428.10.40 -> bộ phận 8431.31.10)',
      ],
      dieuKienLuat: 'Dòng 8431.31.10 áp cho máy thuộc 8428.10.39 hoặc 8428.10.40; dòng 8431.31.20 áp cho máy thuộc 8428.10.31 (để chở người) hoặc 8428.40.00.',
      batBuoc: true,
    };
    return {
      nhomMayChu: '8428',
      phanNhomMayChu: '842810',
      maMayChuMucX: null,
      ungVienMayChuMucX,
      ungVienBoPhan,
      trangThai: 'DUNG_HOI',
      maBoPhan8: null,
      cauHoi,
      trichMayChu: ['bieu:84281031', 'bieu:84281039'],
    };
  }

  // 4) Tổng quát: máy chủ chưa đủ chi tiết tới mức X (kể cả khi pnMayChu 6 số có nhiều nhánh 8 số hẹp hơn) -> DUNG_HOI
  const dsLaMayChuPn = pnMayChu
    ? Object.keys(taxData).filter((k) => /^\d{8}$/.test(k) && k.startsWith(pnMayChu)).sort()
    : [];
  const luaChon = dsLaMayChuPn.length >= 2
    ? dsLaMayChuPn.map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`)
    : ungVienBoPhan.map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`);
  const moTaNhanh = ungVienBoPhan.map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`);
  const trichMayChu = (dsLaMayChuPn.length ? dsLaMayChuPn : ungVienMayChuMucX)
    .slice(0, 4)
    .filter((m) => Boolean(chu(`bieu:${m}`)))
    .map((m) => `bieu:${m}`);

  const cauHoiTongQuat = {
    khoa: 'mayChu_maMucX',
    noiDung: dsLaMayChuPn.length >= 2
      ? `Máy chủ (${mayChu?.ten || pnMayChu}) thuộc đúng dòng 8 số nào trong phân nhóm ${pnMayChu} (${dsLaMayChuPn.join(', ')}) để chọn đúng dòng bộ phận tương ứng?`
      : `Máy chủ (${mayChu?.ten || nhomMayChu || 'chưa rõ'}) thuộc phân nhóm/dòng nào trong các mã tham chiếu ${ungVienMayChuMucX.join(', ')}?`,
    luaChon,
    dieuKienLuat: `Biểu thuế tách dòng 8 số của bộ phận theo đúng mã mức X của máy chủ (kể cả dòng Loại khác anh em): ${moTaNhanh.join('; ')}.`,
    batBuoc: true,
  };
  return {
    nhomMayChu,
    phanNhomMayChu: pnMayChu,
    maMayChuMucX: null,
    ungVienMayChuMucX: dsLaMayChuPn.length ? [...new Set([...ungVienMayChuMucX, ...dsLaMayChuPn])].sort() : ungVienMayChuMucX,
    ungVienBoPhan,
    trangThai: 'DUNG_HOI',
    maBoPhan8: null,
    cauHoi: cauHoiTongQuat,
    trichMayChu,
  };
}

/** Chặn rơi vào danh sách mã cấm. */
function kiemTraCamMa8(ma8, camMa8 = []) {
  if (!ma8) return null;
  const tapCam = new Set((camMa8 || []).map(chiChuSo).filter(Boolean));
  return tapCam.has(chiChuSo(ma8)) ? null : ma8;
}

/**
 * Xác định phân loại bộ phận máy theo Chú giải 2 Phần XVI và đệ quy máy chủ bước B6 (ADR-0004).
 *
 * @param {object} dauVao đầu vào chuẩn hợp đồng S2
 * @param {object} [tuyChon] { camMa8?: string[], kemGoiBac?: boolean }
 * @returns {object} kết quả chuẩn hợp đồng S2
 */
function xacDinhMayChuBoPhan(dauVao = {}, tuyChon = {}) {
  const input = dauVao && typeof dauVao === 'object' ? dauVao : {};
  const camMa8 = new Set((tuyChon.camMa8 || []).map(chiChuSo).filter(Boolean));

  const kqCg2 = chayChuGiai2TheoThuTu(input);
  const dsTrichYeuCau = [];
  const coPhanXV = coVatLieuPhanXV(input);

  // Trường hợp Chú giải 2 Phần XVI yêu cầu dừng hỏi ngay ở bậc 4 (thiếu trucQuay / nhomMayMe / dungDien)
  if (kqCg2.trangThai === 'DUNG_HOI') {
    if (kqCg2.buocDung === '2a_DINH_DANH_RIENG') dsTrichYeuCau.push('phan:XVI:cg:2:a', 'phan:XVI:cg:2:b');
    else if (kqCg2.buocDung === '2b_BO_PHAN_CHUYEN_DUNG') dsTrichYeuCau.push('phan:XVI:cg:2:b', 'phan:XVI:cg:2:c');
    else dsTrichYeuCau.push('phan:XVI:cg:2:c');

    const trichDan = gopTrichDanGhim(dsTrichYeuCau);
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: trichDan[0]?.idCau || 'gir:1', reasonVi: kqCg2.lyDo }],
      { camVienDan: CAM_QUY_TAC_3, trichDan, group: 's2-chu-giai-2-phan-xvi' },
    );
    return baoDamBatBienKetQua({
      cauTruc: CAU_TRUC_BO_PHAN,
      trangThai: 'DUNG_HOI',
      nhom4: null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8: [],
      thanhPhanChinh: null,
      dongKhaiRieng: [],
      truyVetMayChu: {
        nhomMayChu: rutNhomMayMe(input)[0] || null,
        phanNhomMayChu: chiChuSo(input.mayChu?.phanNhom).slice(0, 6) || null,
        maMayChuMucX: null,
        trangThai: 'DUNG_HOI',
        cauHoi: kqCg2.cauHoi,
      },
      cauHoi: kqCg2.cauHoi,
      gir,
      trichDan,
      buocChuGiai2: kqCg2.buocDung,
      vetChuGiai2: kqCg2.vetXet || [],
      lyDo: kqCg2.lyDo,
    });
  }

  const nhom4 = /^\d{4}$/.test(String(kqCg2.nhomKetQua || '')) ? String(kqCg2.nhomKetQua) : null;
  const nhomMayChu = rutNhomMayMe(input)[0] || null;

  // Nhánh 1: Loại trừ Chú giải 1 Phần XVI / Chú giải 2 Phần XV
  if (kqCg2.buocDung === 'LOAI_TRU_CHU_GIAI_1') {
    if (kqCg2.diemLoaiTru === '1(g)') dsTrichYeuCau.push('phan:XVI:cg:1:g', 'phan:XV:cg:2');
    else if (kqCg2.diemLoaiTru === '1(a)') dsTrichYeuCau.push('phan:XVI:cg:1:a');
    else dsTrichYeuCau.push('phan:XVI:cg:1');
    if (nhom4) dsTrichYeuCau.push(`bieu:${nhom4}`);

    const dsLa = nhom4 ? Object.keys(taxData).filter((m) => /^\d{8}$/.test(m) && m.startsWith(nhom4)).sort() : [];
    const ma8Don = dsLa.length === 1 ? kiemTraCamMa8(dsLa[0], [...camMa8]) : null;
    const trichDan = gopTrichDanGhim(dsTrichYeuCau);
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: trichDan[0]?.idCau || 'gir:1', reasonVi: kqCg2.lyDo }],
      { camVienDan: CAM_QUY_TAC_3, decidedHs: ma8Don || nhom4, trichDan, group: 's2-loai-tru-chu-giai-1' },
    );
    return baoDamBatBienKetQua({
      cauTruc: CAU_TRUC_BO_PHAN,
      trangThai: ma8Don ? 'CHOT' : 'DUNG_HOI',
      nhom4,
      phanNhom6: ma8Don ? ma8Don.slice(0, 6) : null,
      ma8: ma8Don,
      ungVienMa8: dsLa.filter((m) => !camMa8.has(m)).slice(0, 8),
      thanhPhanChinh: Array.isArray(input.thanhPhan) ? (input.thanhPhan[0] || null) : null,
      dongKhaiRieng: [],
      truyVetMayChu: null,
      cauHoi: ma8Don
        ? null
        : {
            khoa: `chiTietDong8_${nhom4 || 'loaiTru'}`,
            noiDung: `Hàng đã bị loại khỏi Phần XVI về nhóm ${nhom4 || 'theo chất liệu'}; cần bổ sung thông số để chọn đúng phân nhóm và dòng 8 số trong nhóm ${nhom4 || ''}.`,
            luaChon: dsLa.slice(0, 5).map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`),
            dieuKienLuat: `${kqCg2.lyDo} Cần dữ kiện bậc 6 và bậc 8 để chốt mã 8 số theo Quy tắc 6.`,
            batBuoc: true,
          },
      gir,
      trichDan,
      buocChuGiai2: kqCg2.buocDung,
      vetChuGiai2: kqCg2.vetXet || [],
      lyDo: kqCg2.lyDo,
    });
  }

  // Nhánh 2: Chú giải 2(a) Phần XVI — Nhóm định danh riêng luôn thắng nhóm bộ phận 2(b)
  // Ngoại lệ hợp lý: khi nhóm 2(a) trùng chính nhóm máy chủ (vd lõi lọc 8421.99 của máy lọc 8421.23) và có dòng B6 tham chiếu máy chủ,
  // chuyển xuống Nhánh 3 đệ quy máy chủ B6 thay vì liệt kê dòng máy hoàn chỉnh.
  const maMayChuLocSom = chiChuSo(input.mayChu?.ma8 || input.mayChu?.phanNhom || input.mayChu?.nhom);
  const canDeQuyCungNhom = kqCg2.buocDung === '2a_DINH_DANH_RIENG'
    && nhom4 && nhomMayChu && nhom4 === nhomMayChu
    && timDongThamChieuMayChu(nhom4, maMayChuLocSom).length > 0;

  if (kqCg2.buocDung === '2a_DINH_DANH_RIENG' && !canDeQuyCungNhom) {
    dsTrichYeuCau.push('phan:XVI:cg:2:a');
    if (nhomMayChu && nhomMayChu !== nhom4) {
      const pnBoPhanMayChu = `${nhomMayChu}90`;
      if (chu(`bieu:${pnBoPhanMayChu}`)) dsTrichYeuCau.push(`bieu:${pnBoPhanMayChu}`);
      for (const ma of Object.keys(taxData)) {
        if (ma.startsWith(pnBoPhanMayChu)) camMa8.add(ma);
      }
    }

    let phanNhom6 = null;
    let ma8 = null;
    let ungVienMa8 = [];
    let trangThai = 'CHOT';
    let cauHoi = null;
    let lyDo = kqCg2.lyDo;

    if (nhom4 === '8414') {
      const kqQuat = phanLoaiQuat8414(input);
      trangThai = kqQuat.trangThai;
      phanNhom6 = kqQuat.phanNhom6;
      ungVienMa8 = kqQuat.ungVienMa8;
      cauHoi = kqQuat.cauHoi;
      dsTrichYeuCau.push(...(kqQuat.trichThem || []));
      if (kqQuat.ma8) {
        ma8 = kiemTraCamMa8(kqQuat.ma8, [...camMa8]);
        if (!ma8) {
          trangThai = 'DUNG_HOI';
          ungVienMa8 = ungVienMa8.filter((m) => !camMa8.has(m));
          cauHoi = taoCauHoiBiChanCamMa8(kqQuat.ma8, nhom4, ungVienMa8);
          lyDo = `Mã dự kiến ${kqQuat.ma8} bị chặn bởi rào camMa8; dừng hỏi để xác minh lại nhánh hợp lệ.`;
        }
      }
    } else if (nhom4) {
      dsTrichYeuCau.push(`bieu:${nhom4}`);
      const dsLa = Object.keys(taxData).filter((m) => /^\d{8}$/.test(m) && m.startsWith(nhom4)).sort();
      if (dsLa.length === 1) {
        ma8 = kiemTraCamMa8(dsLa[0], [...camMa8]);
        phanNhom6 = dsLa[0].slice(0, 6);
        ungVienMa8 = ma8 ? [ma8] : [];
        if (!ma8) {
          trangThai = 'DUNG_HOI';
          cauHoi = taoCauHoiBiChanCamMa8(dsLa[0], nhom4, []);
          lyDo = `Mã dự kiến ${dsLa[0]} bị chặn bởi rào camMa8; dừng hỏi để xác minh lại.`;
        }
      } else {
        trangThai = 'DUNG_HOI';
        ungVienMa8 = dsLa.filter((m) => !camMa8.has(m)).slice(0, 8);
        cauHoi = {
          khoa: `chiTietDong8_${nhom4}`,
          noiDung: `Bộ phận định danh riêng thuộc nhóm ${nhom4} theo Chú giải 2(a) Phần XVI; cần bổ sung thông số kỹ thuật để tách xuống phân nhóm 6 số và dòng 8 số.`,
          luaChon: ungVienMa8.slice(0, 5).map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`),
          dieuKienLuat: `Chú giải 2(a) Phần XVI giữ bộ phận tại nhóm ${nhom4}; theo Quy tắc 6 cần thêm thông số để chốt dòng 8 số.`,
          batBuoc: true,
        };
      }
    }

    const trichDan = gopTrichDanGhim(dsTrichYeuCau);
    const dsGir = [
      {
        ruleKey: '1',
        idCau: 'phan:XVI:cg:2:a',
        reasonVi: `Áp dụng Chú giải 2(a) Phần XVI: bộ phận định danh riêng tại nhóm ${nhom4} thắng nhóm bộ phận máy chủ.`,
      },
    ];
    if (phanNhom6 || ma8) {
      dsGir.push({
        ruleKey: '6',
        idCau: ma8 ? `bieu:${ma8}` : `bieu:${phanNhom6}`,
        reasonVi: `Phân loại ở cấp phân nhóm ${phanNhom6 || ''} theo nội dung phân nhóm cùng cấp.`,
      });
    }
    const gir = phatGirChuan(dsGir, {
      camVienDan: CAM_QUY_TAC_3,
      decidedHs: ma8 || phanNhom6 || nhom4,
      trichDan,
      group: 's2-chu-giai-2a-dinh-danh-rieng',
    });

    const ketQua = baoDamBatBienKetQua({
      cauTruc: CAU_TRUC_BO_PHAN,
      trangThai,
      nhom4,
      phanNhom6,
      ma8,
      ungVienMa8,
      thanhPhanChinh: Array.isArray(input.thanhPhan) ? (input.thanhPhan[0] || null) : null,
      dongKhaiRieng: [],
      truyVetMayChu: nhomMayChu
        ? {
            nhomMayChu,
            phanNhomMayChu: chiChuSo(input.mayChu?.phanNhom).slice(0, 6) || null,
            maMayChuMucX: null,
            trangThai: trangThai === 'DUNG_HOI' ? 'DUNG_HOI' : 'BO_QUA_VI_2A_THANG',
            lyDo: `Chú giải 2(a) Phần XVI giữ hàng tại nhóm định danh riêng ${nhom4}, chặn rơi sang bộ phận của ${nhomMayChu}.`,
            cauHoi: trangThai === 'DUNG_HOI' ? cauHoi : null,
          }
        : null,
      cauHoi,
      gir,
      trichDan,
      buocChuGiai2: kqCg2.buocDung,
      vetChuGiai2: kqCg2.vetXet || [],
      lyDo,
    });
    if (tuyChon.kemGoiBac && nhom4) ketQua.goiBac = goiBac({ nut: phanNhom6 || nhom4, q: input.tenHang });
    return ketQua;
  }

  // Nhánh 3: Chú giải 2(b) Phần XVI (hoặc bộ phận cùng nhóm có dòng tham chiếu máy chủ) -> B6 đệ quy máy chủ
  if (kqCg2.buocDung === '2b_BO_PHAN_CHUYEN_DUNG' || canDeQuyCungNhom) {
    if (coPhanXV && nhom4 && /^(84|85)/.test(nhom4)) dsTrichYeuCau.push('phan:XV:cg:1:f');
    dsTrichYeuCau.push(canDeQuyCungNhom ? 'phan:XVI:cg:2:a' : 'phan:XVI:cg:2:b');

    const maMayChuLoc = chiChuSo(input.mayChu?.ma8 || input.mayChu?.phanNhom || input.mayChu?.nhom);
    const dongThamChieu = nhom4 ? timDongThamChieuMayChu(nhom4, maMayChuLoc) : [];

    if (dongThamChieu.length > 0) {
      const tapPn6 = new Set(dongThamChieu.map((d) => d.pn6));
      const phanNhom6 = tapPn6.size === 1 ? [...tapPn6][0] : null;
      const ungVienTho = gomUngVienBoPhan(dongThamChieu, maMayChuLoc);
      for (const ma of ungVienTho) dsTrichYeuCau.push(`bieu:${ma}`);

      const truyVet = phanLoaiMayChuMucX(input.mayChu || {}, dongThamChieu, input);
      dsTrichYeuCau.push(...(truyVet.trichMayChu || []));

      let ma8Chot = null;
      let trangThai = 'DUNG_HOI';
      let cauHoi = truyVet.cauHoi;
      let trangThaiTruyVet = truyVet.trangThai;
      let ungVienMa8 = ungVienTho;
      let lyDo;

      if (truyVet.trangThai === 'CHOT' && truyVet.maBoPhan8) {
        const kiemCam = kiemTraCamMa8(truyVet.maBoPhan8, [...camMa8]);
        if (kiemCam) {
          ma8Chot = kiemCam;
          trangThai = 'CHOT';
          cauHoi = null;
          lyDo = `Đệ quy máy chủ chốt ${truyVet.maMayChuMucX} -> dòng bộ phận ${ma8Chot}.`;
        } else {
          ma8Chot = null;
          trangThai = 'DUNG_HOI';
          trangThaiTruyVet = 'DUNG_HOI';
          ungVienMa8 = ungVienTho.filter((m) => !camMa8.has(m));
          cauHoi = taoCauHoiBiChanCamMa8(truyVet.maBoPhan8, nhom4, ungVienMa8);
          lyDo = `Dòng bộ phận dự kiến ${truyVet.maBoPhan8} bị chặn bởi rào camMa8; dừng hỏi để xác minh lại nhánh máy chủ hợp lệ.`;
        }
      } else {
        lyDo = `Thiếu dữ kiện quyết định nhánh máy chủ mức X${phanNhom6 ? ` trong phân nhóm ${phanNhom6}` : ` trong nhóm ${nhom4}`}; dừng hỏi, không đoán mã 8 số.`;
      }

      const trichDan = gopTrichDanGhim(dsTrichYeuCau);
      const idCauCg2 = canDeQuyCungNhom ? 'phan:XVI:cg:2:a' : 'phan:XVI:cg:2:b';
      const gir = phatGirChuan(
        [
          {
            ruleKey: '1',
            idCau: idCauCg2,
            reasonVi: canDeQuyCungNhom
              ? `Áp dụng Chú giải 2(a) Phần XVI kết hợp đệ quy B6: bộ phận thuộc cùng nhóm ${nhom4} đối chiếu phân nhóm bộ phận theo máy chủ ${nhomMayChu || ''}.`
              : `Áp dụng Chú giải 2(b) Phần XVI: bộ phận chuyên dùng cho máy chủ thuộc nhóm ${nhomMayChu || ''} xếp vào nhóm ${nhom4}.`,
          },
          {
            ruleKey: '6',
            idCau: ma8Chot ? `bieu:${ma8Chot}` : `bieu:${ungVienTho[0]}`,
            reasonVi: `So sánh các dòng cùng cấp${phanNhom6 ? ` trong phân nhóm ${phanNhom6}` : ` trong nhóm ${nhom4}`} theo đệ quy phân loại máy chủ bước B6.`,
          },
        ],
        {
          camVienDan: CAM_QUY_TAC_3,
          decidedHs: ma8Chot || phanNhom6 || nhom4,
          trichDan,
          group: 's2-de-quy-may-chu-b6',
        },
      );

      const ketQua = baoDamBatBienKetQua({
        cauTruc: CAU_TRUC_BO_PHAN,
        trangThai,
        nhom4,
        phanNhom6,
        ma8: ma8Chot,
        ungVienMa8,
        thanhPhanChinh: Array.isArray(input.thanhPhan) ? (input.thanhPhan[0] || null) : null,
        dongKhaiRieng: [],
        truyVetMayChu: {
          nhomMayChu: truyVet.nhomMayChu,
          phanNhomMayChu: truyVet.phanNhomMayChu,
          maMayChuMucX: trangThai === 'CHOT' ? truyVet.maMayChuMucX : null,
          ungVienMayChuMucX: truyVet.ungVienMayChuMucX,
          trangThai: trangThaiTruyVet,
          cauHoi,
        },
        cauHoi,
        gir,
        trichDan,
        buocChuGiai2: kqCg2.buocDung,
        vetChuGiai2: kqCg2.vetXet || [],
        lyDo,
      });
      if (tuyChon.kemGoiBac && (phanNhom6 || nhom4)) ketQua.goiBac = goiBac({ nut: phanNhom6 || nhom4, q: input.tenHang });
      return ketQua;
    }

    // Bộ phận 2(b) nhưng không có dòng tham chiếu "Của ... thuộc phân nhóm X" khớp máy chủ này
    if (nhom4) dsTrichYeuCau.push(`bieu:${nhom4}`);
    const dsLaNhom = nhom4 ? Object.keys(taxData).filter((m) => /^\d{8}$/.test(m) && m.startsWith(nhom4)).sort() : [];
    const ma8Don = dsLaNhom.length === 1 ? kiemTraCamMa8(dsLaNhom[0], [...camMa8]) : null;
    const trichDan = gopTrichDanGhim(dsTrichYeuCau);
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: 'phan:XVI:cg:2:b', reasonVi: kqCg2.lyDo }],
      { camVienDan: CAM_QUY_TAC_3, decidedHs: ma8Don || nhom4, trichDan, group: 's2-chu-giai-2b' },
    );
    const cauHoi2b = ma8Don
      ? null
      : {
          khoa: `chiTietDong8_${nhom4 || '2b'}`,
          noiDung: `Bộ phận chuyên dùng cho máy thuộc nhóm ${nhomMayChu || '?'} đã vào nhóm ${nhom4 || '?'}; cần bổ sung tên cụ thể/chủng loại bộ phận để tách xuống phân nhóm 6 số và dòng 8 số.`,
          luaChon: dsLaNhom.slice(0, 5).map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`),
          dieuKienLuat: `Chú giải 2(b) Phần XVI xếp bộ phận vào nhóm ${nhom4 || ''}; không có dòng tham chiếu máy chủ khớp trực tiếp nên cần dữ kiện phân nhóm 6 số/8 số.`,
          batBuoc: true,
        };
    return baoDamBatBienKetQua({
      cauTruc: CAU_TRUC_BO_PHAN,
      trangThai: ma8Don ? 'CHOT' : 'DUNG_HOI',
      nhom4,
      phanNhom6: ma8Don ? ma8Don.slice(0, 6) : null,
      ma8: ma8Don,
      ungVienMa8: dsLaNhom.filter((m) => !camMa8.has(m)).slice(0, 8),
      thanhPhanChinh: Array.isArray(input.thanhPhan) ? (input.thanhPhan[0] || null) : null,
      dongKhaiRieng: [],
      truyVetMayChu: {
        nhomMayChu,
        phanNhomMayChu: chiChuSo(input.mayChu?.phanNhom).slice(0, 6) || null,
        maMayChuMucX: null,
        trangThai: 'KHONG_CAN_DE_QUY_B6',
        cauHoi: cauHoi2b,
      },
      cauHoi: cauHoi2b,
      gir,
      trichDan,
      buocChuGiai2: kqCg2.buocDung,
      vetChuGiai2: kqCg2.vetXet || [],
      lyDo: kqCg2.lyDo,
    });
  }

  // Nhánh 4: Chú giải 2(c) Phần XVI — Phần còn lại 84.87 / 85.48
  dsTrichYeuCau.push('phan:XVI:cg:2:c');
  if (nhom4) dsTrichYeuCau.push(`bieu:${nhom4}`);
  const dsLa2c = nhom4 ? Object.keys(taxData).filter((m) => /^\d{8}$/.test(m) && m.startsWith(nhom4)).sort() : [];
  const ma8Don2c = dsLa2c.length === 1 ? kiemTraCamMa8(dsLa2c[0], [...camMa8]) : null;
  const trichDan = gopTrichDanGhim(dsTrichYeuCau);
  const gir = phatGirChuan(
    [{ ruleKey: '1', idCau: 'phan:XVI:cg:2:c', reasonVi: kqCg2.lyDo }],
    { camVienDan: CAM_QUY_TAC_3, decidedHs: ma8Don2c || nhom4, trichDan, group: 's2-chu-giai-2c' },
  );
  return baoDamBatBienKetQua({
    cauTruc: CAU_TRUC_BO_PHAN,
    trangThai: ma8Don2c ? 'CHOT' : 'DUNG_HOI',
    nhom4,
    phanNhom6: ma8Don2c ? ma8Don2c.slice(0, 6) : null,
    ma8: ma8Don2c,
    ungVienMa8: dsLa2c.filter((m) => !camMa8.has(m)).slice(0, 8),
    thanhPhanChinh: Array.isArray(input.thanhPhan) ? (input.thanhPhan[0] || null) : null,
    dongKhaiRieng: [],
    truyVetMayChu: null,
    cauHoi: ma8Don2c
      ? null
      : {
          khoa: `chiTietDong8_${nhom4 || '2c'}`,
          noiDung: `Bộ phận thuộc nhóm ${nhom4} theo Chú giải 2(c) Phần XVI; cần bổ sung thông số cấu tạo để chọn đúng phân nhóm 6 số và dòng 8 số.`,
          luaChon: dsLa2c.slice(0, 5).map((m) => `${m}: ${String(taxData[m]?.vn || '').replace(/^[-\s]+/, '')}`),
          dieuKienLuat: `Chú giải 2(c) Phần XVI xếp vào nhóm ${nhom4}; theo Quy tắc 6 cần thêm thông số để phân định giữa các dòng 8 số anh em.`,
          batBuoc: true,
        },
    gir,
    trichDan,
    buocChuGiai2: kqCg2.buocDung,
    vetChuGiai2: kqCg2.vetXet || [],
    lyDo: kqCg2.lyDo,
  });
}

module.exports = {
  CO_TRIEN_KHAI,
  THU_TU_AP_DUNG,
  dangBatHangPhucHop,
  xacDinhMayChuBoPhan,
  timDongThamChieuMayChu,
  phanLoaiMayChuMucX,
  ghimTrichDan,
  gopTrichDanGhim,
  phatGirChuan,
  taoCauHoiBiChanCamMa8,
  baoDamBatBienKetQua,
  chiChuSo,
  chuanVanBan,
  docBoolean,
};
