// lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js — Đối chiếu tiền lệ TB-TCHQ (Hướng F), bậc đã chứng minh, hợp đồng kết quả, S4 và S6.
'use strict';

const fs = require('node:fs');

const { chuanMaBieu } = require('../bac-bieu');
const { chu } = require('../ghim-toa-do');
const { tinhTrongSoRuiRo } = require('../trong-so-rui-ro');
const { dungGoiBaoVeToKhai } = require('../goi-bao-ve-to-khai');
const {
  TEP_TIEN_LE,
  TRANG_THAI_H4,
  lamSachPhanTram,
  boDauThuong,
  chiChuSo,
  tachTuKhoaRanhGioi,
} = require('./nen-tang');

let _cacheTienLe = null;
// Bộ lọc kho tiền lệ cho phép đối chiếu cuối. Mặc định null: đường khách dùng đủ kho. Chỉ thước đo đặt bộ lọc này khi đo trên
// chính kho thông báo phân loại, để phép đối chiếu cuối không nhìn thấy thông báo của chính ca đang đo (nửa THU), cùng lý do
// thước đo bỏ kênh K_TIEN_LE và hồ sơ chữ chỉ nạp nửa DUC.
let _locKhoTienLe = null;

/** Đặt (hoặc gỡ, với null) bộ lọc kho tiền lệ: fn({ ma, soTb }) trả true thì giữ. Xoá bộ nhớ đệm để lần nạp sau áp bộ lọc mới. */
function datBoLocKhoTienLe(fn) {
  _locKhoTienLe = typeof fn === 'function' ? fn : null;
  _cacheTienLe = null;
}

/**
 * Bộ nhận thông báo đã bị Hải quan sửa đổi, thay thế (bảng data/tien-le-thay-the.json), cùng luật với lib/data.js:
 * thông báo đã bị thay thế không được dùng làm căn cứ lúc chạy. Tắt khẩn cấp bằng công tắc sẵn có HS_LOC_TB_THAY_THE=false.
 * Trả null khi tắt, bảng rỗng hoặc mô-đun lỗi: khi đó kho giữ nguyên như trước.
 */
function boNhanDaBiThayThe() {
  if (process.env.HS_LOC_TB_THAY_THE === 'false') return null;
  try {
    // eslint-disable-next-line global-require
    const thay = require('../../tien-le-thay-the');
    const bang = thay.danhSach();
    if (!Array.isArray(bang) || bang.length === 0) return null;
    return (item, maKey) => Boolean(thay.thayTheCua(item, bang, maKey));
  } catch {
    return null;
  }
}

/** Nạp kho tiền lệ TB-TCHQ (data/precedents.json) có bộ nhớ đệm. Bỏ thông báo đã bị thay thế (xem boNhanDaBiThayThe). */
function napKhoTienLe() {
  if (_cacheTienLe) return _cacheTienLe;
  const ds = [];
  const daBiThayThe = boNhanDaBiThayThe();
  if (fs.existsSync(TEP_TIEN_LE)) {
    try {
      const data = JSON.parse(fs.readFileSync(TEP_TIEN_LE, 'utf8'));
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        for (const [k, arr] of Object.entries(data)) {
          if (!Array.isArray(arr)) continue;
          for (const item of arr) {
            if (!item || typeof item !== 'object') continue;
            const ma = chiChuSo(item.hsCode || item.hs || k);
            const soTb = item.tbTchqNumber || item.number || null;
            if (_locKhoTienLe && !_locKhoTienLe({ ma, soTb })) continue;
            if (daBiThayThe && daBiThayThe(item, k)) continue;
            const tenHang = item.productName || item.name || '';
            ds.push({
              ma,
              soTb,
              ngay: typeof item.issuedDate === 'string' ? item.issuedDate : null,
              tenHang,
              tenNorm: boDauThuong(tenHang),
              tapTu: new Set(tachTuKhoaRanhGioi(tenHang)),
            });
          }
        }
      }
    } catch {
      /* giữ mảng rỗng nếu tệp lỗi */
    }
  }
  _cacheTienLe = ds;
  return _cacheTienLe;
}

// Chế độ tb-moi-bat-soat của công tắc HS_THE_BAN_CHAT (ADR-0023 mục 7, mặc định TẮT).
// Tắt: đầu ra của traDoiChieuTienLeCuoi giữ nguyên từng trường như trước.
const { batCheDo } = require('../../ban-chat/che-do');
const batLuatDungTbMoi = () => batCheDo('tb-moi-bat-soat');

const chuanSoTb = (s) => String(s == null ? '' : s).replace(/\s+/g, '').toUpperCase();

/** Quan hệ sửa đổi, thay thế của một thông báo, tra bảng sẵn có (lib/tien-le-thay-the.js). Lỗi đọc bảng thì coi như không thấy. */
function traThayThe(soTb, ngay, ma) {
  try {
    // eslint-disable-next-line global-require
    const tt = require('../../tien-le-thay-the');
    const ds = tt.danhSach();
    const bi = tt.thayTheCua({ tbTchqNumber: soTb, issuedDate: ngay }, ds, ma);
    const so = chuanSoTb(soTb);
    const thayCho = so && ngay
      ? ds.filter((m) => chuanSoTb(m?.moi?.soHieu) === so && String(m?.moi?.ngay || '') === ngay).map((m) => m.cu?.soHieu).filter(Boolean)
      : [];
    return { thayBoi: bi ? { soTb: bi.moi?.soHieu || null, ngay: bi.moi?.ngay || null, ma: bi.moi?.ma || null } : null, thayCho };
  } catch {
    return { thayBoi: null, thayCho: [] };
  }
}

const NHAN_MUC_CANH_BAO = {
  CU: 'ban hành trước ngày Danh mục đang áp dụng có hiệu lực',
  KHONG_RO_NGAY: 'không rõ ngày ban hành',
  MOI: 'thông báo mới, chưa xác định là cùng mặt hàng',
};

// Thông báo mới, trùng trên các trục máy nhận ra, nhưng thẻ nhóm còn nét máy chưa thấy: không được nói "cùng mặt hàng".
const NHAN_MOI_THE_CHUA_DU = 'thông báo mới, trùng trên các trục máy nhận ra nhưng thẻ nhóm còn nét máy chưa thấy nên chưa xác định là cùng mặt hàng';

/**
 * Luật dừng theo độ mới của thông báo (ADR-0023 mục 7), chỉ chạy khi HS_THE_BAN_CHAT bật chế độ tb-moi-bat-soat.
 * Không đổi mã (L3) và không hạ `reviewNeeded`: mọi thông báo lệch mã vẫn hạ trạng thái tự chốt như trước (ADR-0014 mục 5).
 * Việc thêm: xếp từng thông báo lệch vào mức BAT_SOAT_TB_MOI hoặc CANH_BAO, nêu số hiệu và ngày trong lý do.
 */
function apLuatDungTbMoi(ketQuaLech, { maSo, dauVao, banGoc }) {
  let luat;
  try {
    // eslint-disable-next-line global-require
    luat = require('../../ban-chat/luat-dung-thong-bao');
  } catch {
    return ketQuaLech;
  }
  const moTaKhach = `${dauVao.tenHang || ''} ${dauVao.moTa || ''}`.trim();
  const nhomChot = maSo.slice(0, 4);
  const danhSach = ketQuaLech.tienLeKhac.map((x) => {
    const goc = banGoc.get(x) || {};
    const nhomTb = String(x.ma || '').slice(0, 4);
    const ttChot = luat.thongTinNhom(nhomChot);
    const ttTb = nhomTb === nhomChot ? ttChot : luat.thongTinNhom(nhomTb);
    const trucChot = ttChot ? ttChot.trucDung : null; const trucTb = ttTb ? ttTb.trucDung : null;
    const trucDung = trucChot || trucTb ? [...new Set([...(trucChot || []), ...(trucTb || [])])].sort() : null;
    // Phép so trục chỉ được kết luận cùng mặt hàng khi thẻ của cả hai nhóm đầy đủ (không còn nét máy chưa thấy).
    const theDayDu = Boolean(ttChot && ttChot.theDayDu && ttTb && ttTb.theDayDu);
    const tt = traThayThe(x.soTb, goc.ngay || null, x.ma);
    const pl = luat.phanLoaiThongBaoLech({
      biThayThe: Boolean(tt.thayBoi),
      ngay: goc.ngay || null,
      trucDung,
      theDayDu,
      moTaKhach,
      moTaThongBao: goc.tenHang || x.tenHang,
      chuong: nhomChot.slice(0, 2),
    });
    return {
      soTb: x.soTb, ma: x.ma, ngay: goc.ngay || null, doMoi: pl.doMoi, matHang: pl.matHang.ketLuan, lyDoMatHang: pl.matHang.lyDo, muc: pl.muc,
      thayBoi: tt.thayBoi, thayCho: tt.thayCho,
    };
  });
  // Thông báo đang KHỚP mã đi theo luật mà đã bị thay thế: người soát cần biết căn cứ khớp đó không còn dùng được.
  const khopDaBiThay = [];
  for (const k of ketQuaLech.tienLeKhop || []) {
    const goc = banGoc.get(k) || {};
    const tt = traThayThe(k.soTb, goc.ngay || null, k.ma);
    if (tt.thayBoi) khopDaBiThay.push({ soTb: k.soTb, ma: k.ma, ngay: goc.ngay || null, thayBoi: tt.thayBoi });
  }
  const moTaThay = (d) => `đã bị thay thế bởi ${d.thayBoi.soTb}${d.thayBoi.ngay ? ` ngày ${d.thayBoi.ngay}` : ''}${d.thayBoi.ma ? `, mã ${d.thayBoi.ma}` : ''}`;
  const batSoat = danhSach.filter((d) => d.muc === 'BAT_SOAT_TB_MOI');
  const conLai = danhSach.filter((d) => d.muc !== 'BAT_SOAT_TB_MOI');
  const nhanCanhBao = (d) => (d.doMoi === 'MOI' && d.lyDoMatHang === 'THE_CON_NET_CHUA_THAY' ? NHAN_MOI_THE_CHUA_DU : NHAN_MUC_CANH_BAO[d.doMoi]);
  const kiCanhBao = conLai.map((d) => `${d.soTb || 'không rõ số hiệu'} (${d.thayBoi ? moTaThay(d) : nhanCanhBao(d)})`).join('; ');
  const cauKhopDaBiThay = khopDaBiThay.length
    ? ` Lưu ý: thông báo đang khớp mã ${maSo} ${khopDaBiThay.map((d) => `${d.soTb} ${moTaThay(d)}`).join('; ')}.`
    : '';
  let canhBao;
  if (batSoat.length > 0) {
    const cau = batSoat.map((d) => `Thông báo ${d.soTb || 'không rõ số hiệu'} ngày ${d.ngay} ban hành theo Danh mục đang áp dụng${d.thayCho.length ? ` (thay thế ${d.thayCho.join(', ')})` : ''}, kết luận mã ${d.ma} cho cùng mặt hàng, khác mã ${maSo} đi theo luật`).join('. ');
    canhBao = `${cau}; không tự chốt, cần người soát; máy giữ nguyên mã ${maSo}.${conLai.length ? ` Còn ${conLai.length} thông báo lệch mã ở mức cảnh báo: ${kiCanhBao}.` : ''}`;
  } else {
    canhBao = `${ketQuaLech.canhBao} Mức cảnh báo: ${kiCanhBao}.`;
  }
  return {
    ...ketQuaLech,
    canhBao: lamSachPhanTram(`${canhBao}${cauKhopDaBiThay}`),
    theoDoMoi: { moc: luat.MOC_DANH_MUC, mucCaoNhat: batSoat.length > 0 ? 'BAT_SOAT_TB_MOI' : 'CANH_BAO', danhSach, khopDaBiThay },
  };
}

/** Số đếm của luật dừng cho lượt chạy bóng: bao nhiêu thông báo lệch mã, bao nhiêu ở mức bắt soát, bao nhiêu chỉ cảnh báo. Không mang chữ. */
function demLuatDungTbMoi(kq) {
  const ds = kq && kq.theoDoMoi && Array.isArray(kq.theoDoMoi.danhSach) ? kq.theoDoMoi.danhSach : null;
  if (!ds) return { daXep: false, soLech: Array.isArray(kq && kq.tienLeKhac) ? kq.tienLeKhac.length : 0, soBatSoat: null, soCanhBao: null, soKhopDaBiThay: null };
  const soBatSoat = ds.filter((d) => d.muc === 'BAT_SOAT_TB_MOI').length;
  return { daXep: true, soLech: ds.length, soBatSoat, soCanhBao: ds.length - soBatSoat, soKhopDaBiThay: (kq.theoDoMoi.khopDaBiThay || []).length };
}

/**
 * Hướng F (ADR-0013 điều 5 & H4): đối chiếu tiền lệ TB-TCHQ CHỈ Ở CUỐI sau khi đi bậc theo luật.
 * So khớp từ theo ranh giới từ để tránh dương tính giả; lệch mã -> gắn reviewNeeded=true, TUYỆT ĐỐI KHÔNG ĐỔI MÃ.
 */
function traDoiChieuTienLeCuoi(maChot, dauVao = {}, tuyChon = {}) {
  const maSo = chiChuSo(maChot);
  if (!maSo || maSo.length < 4) {
    return { daDoiChieu: false, khop: true, reviewNeeded: false, canhBao: null, tienLeKhop: [], tienLeKhac: [] };
  }
  const nguon = Array.isArray(tuyChon.tienLeGia)
    ? tuyChon.tienLeGia.map((x) => {
        const tenHang = x.tenHang || x.productName || '';
        return {
          ma: chiChuSo(x.ma || x.hsCode || x.hs || ''),
          soTb: x.soTb || x.tbTchqNumber || null,
          ngay: x.ngay || x.issuedDate || null,
          tenHang,
          tenNorm: boDauThuong(tenHang),
          tapTu: new Set(tachTuKhoaRanhGioi(tenHang)),
        };
      })
    : napKhoTienLe();

  const tenTruyVan = boDauThuong(dauVao.tenHang || dauVao.moTa || '');
  const tuKhoa = tachTuKhoaRanhGioi(tenTruyVan).filter((w) => w.length >= 3);
  const reCum = tenTruyVan.length >= 8
    ? new RegExp(`(?:^|[^a-z0-9])${tenTruyVan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`)
    : null;

  const tienLeKhop = [];
  const tienLeKhac = [];
  const banGoc = new Map();

  for (const item of nguon) {
    if (!item.ma) continue;
    const trungMa = item.ma === maSo
      || (item.ma.length >= 6 && maSo.startsWith(item.ma))
      || (maSo.length >= 6 && item.ma.startsWith(maSo));
    if (trungMa) {
      if (tienLeKhop.length < 5) {
        const mucKhop = { ma: item.ma, soTb: item.soTb, tenHang: lamSachPhanTram(item.tenHang.slice(0, 140)) };
        banGoc.set(mucKhop, item);
        tienLeKhop.push(mucKhop);
      }
      continue;
    }
    if (tenTruyVan.length >= 8 && item.tenNorm) {
      const chuaCum = reCum ? reCum.test(item.tenNorm) : false;
      const demTu = tuKhoa.length >= 4 ? tuKhoa.filter((w) => item.tapTu.has(w)).length : 0;
      const khopTen = chuaCum || (tuKhoa.length >= 5 && demTu >= tuKhoa.length);
      if (khopTen && item.ma.slice(0, 8) !== maSo.slice(0, 8)) {
        if (tienLeKhac.length < 5) {
          const muc = { ma: item.ma, soTb: item.soTb, tenHang: lamSachPhanTram(item.tenHang.slice(0, 140)) };
          banGoc.set(muc, item);
          tienLeKhac.push(muc);
        }
      }
    }
  }

  // Nếu cùng một số TB-TCHQ đã xác nhận khớp maChot (ví dụ thông báo phân tách hai tình huống nhập rời vs đồng bộ), không coi là lệch
  const tapSoTbKhop = new Set(tienLeKhop.map((x) => x.soTb).filter(Boolean));
  const tienLeLechThuc = tienLeKhac.filter((x) => !x.soTb || !tapSoTbKhop.has(x.soTb));

  if (tienLeLechThuc.length > 0) {
    const ketQuaLech = {
      daDoiChieu: true,
      khop: false,
      reviewNeeded: true,
      canhBao: `Phát hiện ${tienLeLechThuc.length} tiền lệ TB-TCHQ có mô tả trùng khớp nhưng mang mã khác (${tienLeLechThuc.map((x) => x.ma).join(', ')}); giữ nguyên mã theo luật ${maSo} và yêu cầu soát lại.`,
      tienLeKhop,
      tienLeKhac: tienLeLechThuc,
    };
    if (batLuatDungTbMoi()) return apLuatDungTbMoi(ketQuaLech, { maSo, dauVao, banGoc });
    // Chạy bóng (L5): lượt đo chạy SAU khi đã trả khách xin thêm số đếm "nếu bật luật dừng thì xếp mức ra sao".
    // Chỉ thêm một ô số đếm; mọi trường khác giữ nguyên như khi công tắc tắt. Đường khách không bao giờ truyền tuỳ chọn này.
    if (tuyChon.doBanChatBong === true) return { ...ketQuaLech, banChatBong: demLuatDungTbMoi(apLuatDungTbMoi(ketQuaLech, { maSo, dauVao, banGoc })) };
    return ketQuaLech;
  }

  return {
    daDoiChieu: true,
    khop: true,
    reviewNeeded: false,
    canhBao: null,
    tienLeKhop,
    tienLeKhac: [],
  };
}

/**
 * Tính bậc đã chứng minh (null | 4 | 6 | 8) tách biệt hoàn toàn khỏi độ dài mã ứng viên (khế ước S5 §4).
 * Chỉ trả 8 khi status hợp đồng đạt RESOLVED_BY_TABLE (0 reviewNeeded, 0 giaDinh), nút cuối 8 số VÀ kiemVet.dat === true.
 */
function tinhBacDaChungMinhH4({
  trangThai,
  statusHopDong = null,
  maChot = null,
  reviewNeeded = false,
  vet = [],
  ketQuaKiemVet = null,
  s5 = {},
}) {
  if (trangThai === TRANG_THAI_H4.CHUA_PHU_TU_DIEN || trangThai === TRANG_THAI_H4.TACH_DONG) {
    return null;
  }
  if (!Array.isArray(vet) || vet.length === 0) return null;

  const dsBuocKiem = Array.isArray(ketQuaKiemVet?.vet) ? ketQuaKiemVet.vet : null;
  let bacCucBo = null;

  for (let i = 0; i < vet.length; i += 1) {
    if (dsBuocKiem) {
      const b = dsBuocKiem[i];
      const buocDat = b
        && b.duongDi?.ok === true
        && (b.trich || []).every((t) => t.ok)
        && (!b.soatLoaiTru || b.soatLoaiTru.ok)
        && (!b.soatLoaiTruAnhEm || b.soatLoaiTruAnhEm.ok);
      if (!buocDat) break;
    } else if (ketQuaKiemVet && ketQuaKiemVet.dat !== true) {
      break;
    }

    const ma = chuanMaBieu(vet[i]?.chon);
    if (!ma) break;
    if (/^\d{4}$/.test(ma)) bacCucBo = Math.max(bacCucBo || 0, 4);
    else if (/^\d{6}$/.test(ma) || (/^\d{6}:td/.test(ma))) bacCucBo = Math.max(bacCucBo || 0, 6);
    else if (/^\d{8}$/.test(ma)) {
      const duDieuKienBac8 = trangThai === TRANG_THAI_H4.CHOT
        && ketQuaKiemVet?.dat === true
        && (statusHopDong === null || statusHopDong === 'RESOLVED_BY_TABLE');
      bacCucBo = duDieuKienBac8 ? 8 : Math.max(bacCucBo || 0, 6);
    }
  }

  // Truyền đầy đủ khuôn S5 (s5-04: status, results, review, vetDaKiem: { dat, bacCaoNhatDat, vet }) để tương thích chéo khi S5 gộp
  if (typeof s5.tinhBacDaChungMinh === 'function' && statusHopDong) {
    try {
      const kqS5 = s5.tinhBacDaChungMinh({
        status: statusHopDong,
        results: maChot ? [{ hs: maChot, hsLevel: String(maChot).length }] : [],
        review: { needed: Boolean(reviewNeeded) },
        vetDaKiem: {
          dat: ketQuaKiemVet?.dat === true,
          bacCaoNhatDat: bacCucBo,
          vet,
        },
        kiemVet: ketQuaKiemVet,
        vet,
      });
      if (kqS5 && (kqS5.bacDaChungMinh === null || [2, 4, 6, 8].includes(kqS5.bacDaChungMinh))) {
        return kqS5.bacDaChungMinh;
      }
    } catch {
      /* rơi về logic tất định cục bộ bên dưới */
    }
  }

  return bacCucBo;
}

/** Ánh xạ trạng thái H4 sang hợp đồng kết quả phân loại chuẩn (docs/hop-dong/ket-qua-phan-loai.md & S5 §4). */
function anhXaHopDongKetQua({
  trangThai,
  maChot,
  vet = [],
  ketQuaKiemVet = null,
  reviewNeeded = false,
  reviewReasons = [],
  giaDinh = [],
  cauHoi = [],
  lyDoDung = null,
  s5 = {},
}) {
  if (trangThai === TRANG_THAI_H4.CHOT && maChot && ketQuaKiemVet?.dat === true) {
    if (!reviewNeeded && giaDinh.length === 0) {
      const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'RESOLVED_BY_TABLE', maChot, reviewNeeded: false, vet, ketQuaKiemVet, s5 });
      return {
        status: 'RESOLVED_BY_TABLE',
        daChot: bac === 8,
        bacDaChungMinh: bac,
        hienThiBatBuoc: 'Mã đã chốt (chờ người khai xác nhận)',
        review: { needed: false, reasons: [] },
        nextAction: { type: 'USER_CONFIRM', optionsHs: [maChot] },
      };
    }
    const reasons = [
      ...reviewReasons,
      ...(giaDinh.length ? [`Cần người khai xác nhận giả định: ${giaDinh.join('; ')}`] : []),
    ];
    const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'REVIEW', maChot, reviewNeeded: true, vet, ketQuaKiemVet, s5 });
    return {
      status: 'REVIEW',
      daChot: false,
      bacDaChungMinh: bac,
      hienThiBatBuoc: 'Dự kiến mã 8 số — chưa chốt',
      review: { needed: true, reasons },
      nextAction: { type: 'USER_CONFIRM', optionsHs: [maChot] },
    };
  }

  if (trangThai === TRANG_THAI_H4.DUNG_HOI) {
    const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'NEED_FACTS', maChot: null, reviewNeeded: false, vet, ketQuaKiemVet, s5 });
    return {
      status: 'NEED_FACTS',
      daChot: false,
      bacDaChungMinh: bac,
      hienThiBatBuoc: bac === 6 ? 'Dự kiến mã 8 số — chưa chốt' : 'Dự kiến — chưa chốt',
      review: { needed: false, reasons: [] },
      nextAction: { type: 'ASK_USER', questions: cauHoi },
    };
  }

  if (trangThai === TRANG_THAI_H4.TACH_DONG) {
    return {
      status: 'NEEDS_EXPERT',
      daChot: false,
      bacDaChungMinh: null,
      hienThiBatBuoc: 'Tách dòng khai riêng — chờ người khai kiểm tra',
      review: { needed: true, reasons: reviewReasons },
      nextAction: { type: 'HUMAN_REVIEW', reasonCode: 'GATE_BLOCKED', reasonVi: lyDoDung || 'Hàng phức hợp phải tách dòng khai riêng theo Quy tắc 1.' },
    };
  }

  const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'NEEDS_EXPERT', maChot: null, reviewNeeded: true, vet, ketQuaKiemVet, s5 });
  return {
    status: 'NEEDS_EXPERT',
    daChot: false,
    bacDaChungMinh: bac,
    hienThiBatBuoc: 'Chưa xác định được mã — cần chuyên viên / động cơ dự phòng',
    review: { needed: true, reasons: reviewReasons },
    nextAction: {
      type: 'HUMAN_REVIEW',
      reasonCode: 'GATE_BLOCKED',
      reasonVi: lyDoDung || 'Chưa đạt đủ điều kiện kiểm vết luật.',
    },
  };
}

/** Gọi Mũi S4 (lib/tri-thuc/trong-so-rui-ro.js) đúng khế ước tham số (danhSachUngVien 8 số, thongTinHang, coCO). */
async function goiTrongSoRuiRoS4(ma8, { dauVao = {}, duKien = {}, goiCuoi = null, tuyChonS4 = null } = {}) {
  const tapUngVien8 = new Set([ma8]);
  for (const raw of [...(dauVao.danhSachUngVien || []), ...(dauVao.ungVienMa8 || [])]) {
    const so = chiChuSo(raw);
    if (so.length === 8) tapUngVien8.add(so);
  }
  for (const l of goiCuoi?.luaChon || []) {
    const so = chiChuSo(l.id);
    if (so.length === 8) tapUngVien8.add(so);
  }
  return tinhTrongSoRuiRo({
    maChinh: ma8,
    danhSachUngVien: [...tapUngVien8],
    xuatXu: dauVao.xuatXu || 'CN',
    ngayKhai: dauVao.ngayKhai || undefined,
    coCO: dauVao.coCO === true ? true : dauVao.coCO === false ? false : null,
    thongTinHang: {
      tenHang: dauVao.tenHang || '',
      moTa: dauVao.moTa || dauVao.tenHang || '',
      thuocTinh: duKien || {},
    },
    ...(tuyChonS4 ? { tuyChon: tuyChonS4 } : {}),
  });
}

/** Gọi Mũi S6 (lib/tri-thuc/goi-bao-ve-to-khai.js) đủ 3 khóa (statusPhanLoai, kiemVetDat, vet, chuoiIdCau [{idCau,bac,nguyenVan}], attrs). */
function goiBaoVeS6(ma8, { dauVao = {}, duKien = {}, hopDong, kv, vet = [], reviewNeeded = false } = {}) {
  const daCoId = new Set();
  const chuoiIdCau = [];
  for (const b of vet || []) {
    for (const t of b.trich || []) {
      const idCau = String(t?.id || '').trim();
      const nguyenVan = idCau ? chu(idCau) : null;
      if (!idCau || nguyenVan == null || daCoId.has(idCau)) continue;
      daCoId.add(idCau);
      chuoiIdCau.push({ idCau, bac: b.bac ?? null, nguyenVan });
    }
  }
  const attrs = {
    tenHang: dauVao.tenHang || dauVao.moTa || '',
    congDung: dauVao.moTa || dauVao.tenHang || '',
    ...(duKien.vatLieu || duKien.chatLieu ? { chatLieu: duKien.vatLieu || duKien.chatLieu } : {}),
    origin: dauVao.xuatXu || 'CN',
    tinhTrang: 'Mới chưa qua sử dụng',
    ...(dauVao.attrs && typeof dauVao.attrs === 'object' ? dauVao.attrs : {}),
  };
  return dungGoiBaoVeToKhai({
    maHs: ma8,
    statusPhanLoai: hopDong.status,
    kiemVetDat: kv?.dat === true,
    duKien: false,
    reviewNeeded: Boolean(reviewNeeded),
    degraded: false,
    ngayDangKyToKhai: dauVao.ngayKhai || '2026-12-07',
    attrs,
    ...(dauVao.moTa200KyTu ? { moTa200KyTu: dauVao.moTa200KyTu } : {}),
    dieuKienQuyetDinh: Array.isArray(dauVao.dieuKienQuyetDinh) ? dauVao.dieuKienQuyetDinh : [],
    vet,
    chuoiIdCau,
  });
}

module.exports = {
  napKhoTienLe,
  datBoLocKhoTienLe,
  traDoiChieuTienLeCuoi,
  demLuatDungTbMoi,
  tinhBacDaChungMinhH4,
  anhXaHopDongKetQua,
  goiTrongSoRuiRoS4,
  goiBaoVeS6,
};
