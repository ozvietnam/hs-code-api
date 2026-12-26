// lib/ban-chat/luat-dung-thong-bao.js — luật dừng theo độ mới của thông báo (ADR-0023 mục 7). Tất định, 0 LLM.
//
// Khi một thông báo kết quả phân loại có mô tả trùng với hàng của khách nhưng mang mã khác mã đi theo luật:
//   - thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực VÀ xác định được là cùng mặt hàng
//     → mức BAT_SOAT_TB_MOI: không tự chốt, cần người soát, nêu số hiệu và ngày thông báo;
//   - mọi trường hợp khác (thông báo trước mốc, không rõ ngày, chưa xác định cùng mặt hàng) → mức CANH_BAO;
//   - thông báo đã bị Hải quan sửa đổi, thay thế (lib/tien-le-thay-the.js) không còn là căn cứ → luôn CANH_BAO,
//     kèm số hiệu thông báo thay thế nó.
// Mô-đun chỉ PHÂN LOẠI mức. Nó không đổi mã (L3) và không tự quyết có bật cờ cần người soát hay không:
// việc đó thuộc lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js.
//
// "Cùng mặt hàng" (ADR-0023 mục 7): trùng giá trị trên mọi trục mà sổ tay của nhóm dùng để phân biệt.
// Thiếu giá trị ở một trục thì CHUA_XAC_DINH. Mở rộng duy nhất so với chữ ADR: hai mô tả trùng nguyên văn
// (sau khi bỏ dấu, bỏ khoảng trắng thừa) được coi là cùng mặt hàng — đó là bằng chứng mạnh hơn mọi phép so trục.
//
// Máy chỉ biết các trục nó NHẬN RA. Thẻ còn nét ở trạng thái CHUA_THAY, hoặc sổ tay còn điều kiện chưa xếp trục,
// thì có thể còn một trục quyết định mà máy không thấy (ví dụ nhóm 02.03: máy chỉ thấy trục bảo quản, không thấy
// "chân giò còn xương"). Khi đó trùng mọi trục máy thấy KHÔNG đủ để nói cùng mặt hàng: trả CHUA_XAC_DINH.
// Chỉ cho CUNG bằng phép so trục khi thẻ đầy đủ: mọi nét là CO hoặc được người soát xác nhận KHONG_DUNG,
// và không còn điều kiện chưa xếp trục.
//
// Chốt thêm ngày 26/12/2026, khi CEO ký sáu cụm nét và số thẻ đầy đủ tăng nhiều: ở nhóm mà chất liệu chính là tên chất, tên loài
// (định nghĩa CEO chốt), bộ cụm không đọc được tên chất trong mô tả, chỉ thấy "bằng nhựa" của bao bì. Hai axit khác nhau cùng đựng
// can nhựa từng ra CUNG. Nhóm đó chưa được coi là đủ để kết luận CUNG bằng phép so trục.
'use strict';

const { timGiaTriTrenTruc } = require('./net-trong-loi-van');
const { dungThe, MOC_DANH_MUC } = require('./the-ban-chat');
const { napXacNhanKhongDung, napXacNhanCoDung } = require('./bang-truc');

const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/;
const TRAN_MO_TA = 2000;

const gon = (s) => String(s == null ? '' : s).slice(0, TRAN_MO_TA).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Độ mới của thông báo so với mốc Danh mục. Không rõ ngày thì nói rõ là không rõ (L6), không đoán. */
function doMoi(ngay, moc = MOC_DANH_MUC) {
  if (typeof ngay !== 'string' || !RE_NGAY.test(ngay)) return 'KHONG_RO_NGAY';
  return ngay >= moc ? 'MOI' : 'CU';
}

/** Các trục mà thẻ bản chất của một nhóm ghi là có dùng (có điều kiện trong sổ tay hoặc tên nhóm tự nêu). */
function trucNhomDung(the) {
  const ra = new Set();
  if (!the || !the.net) return [];
  for (const n of Object.values(the.net)) {
    for (const t of n.truc || []) ra.add(t.id);
    for (const v of n.trongLoiVanNhom || []) ra.add(v.truc);
    if (n.nguoiSoatThay) ra.add(n.nguoiSoatThay.truc);
  }
  return [...ra].sort();
}

/** Thẻ đầy đủ: không còn nét nào máy chưa thấy và không còn điều kiện chưa xếp trục. */
function theDayDu(the) {
  return Boolean(the && Array.isArray(the.netChuaThay) && the.netChuaThay.length === 0 && the.chuaXep === 0);
}

/**
 * So hai mô tả trên các trục nhóm dùng.
 * @param {{trucDung:string[]|null, theDayDu?:boolean, moTaKhach:string, moTaThongBao:string, chuong?:string}} p
 *   theDayDu: true khi thẻ của (các) nhóm liên quan đầy đủ. Mặc định false: phép so trục không được kết luận CUNG.
 * @returns {{ketLuan:'CUNG'|'KHAC'|'CHUA_XAC_DINH', lyDo:string, truc:Array<{id:string, khach:string[], thongBao:string[], kq:'TRUNG'|'KHAC'|'THIEU'|'LECH_MOT_PHAN'}>}}
 */
function soSanhMatHang({ trucDung, theDayDu: dayDu = false, moTaKhach, moTaThongBao, chuong } = {}) {
  const a = gon(moTaKhach); const b = gon(moTaThongBao);
  if (a && a === b) return { ketLuan: 'CUNG', lyDo: 'MO_TA_TRUNG_NGUYEN_VAN', truc: [] };
  if (!Array.isArray(trucDung)) return { ketLuan: 'CHUA_XAC_DINH', lyDo: 'KHONG_CO_THE_NHOM', truc: [] };
  if (trucDung.length === 0) return { ketLuan: 'CHUA_XAC_DINH', lyDo: 'NHOM_KHONG_DUNG_TRUC_NAO', truc: [] };
  const gom = (s) => new Map(timGiaTriTrenTruc(s, { chuong }).map((g) => [g.truc, g.cum]));
  const gK = gom(moTaKhach); const gT = gom(moTaThongBao);
  const truc = trucDung.map((id) => {
    const k = gK.get(id) || []; const t = gT.get(id) || [];
    let kq;
    if (!k.length || !t.length) kq = 'THIEU';
    else if (k.length === t.length && k.every((c) => t.includes(c))) kq = 'TRUNG';
    else if (!k.some((c) => t.includes(c))) kq = 'KHAC';
    else kq = 'LECH_MOT_PHAN';
    return { id, khach: k, thongBao: t, kq };
  });
  if (truc.some((x) => x.kq === 'KHAC')) return { ketLuan: 'KHAC', lyDo: 'KHAC_GIA_TRI_TREN_TRUC', truc };
  if (truc.every((x) => x.kq === 'TRUNG')) {
    return dayDu === true
      ? { ketLuan: 'CUNG', lyDo: 'TRUNG_MOI_TRUC', truc }
      : { ketLuan: 'CHUA_XAC_DINH', lyDo: 'THE_CON_NET_CHUA_THAY', truc };
  }
  return { ketLuan: 'CHUA_XAC_DINH', lyDo: 'THIEU_GIA_TRI_TREN_TRUC', truc };
}

/**
 * Phân loại một thông báo lệch mã.
 * @returns {{muc:'BAT_SOAT_TB_MOI'|'CANH_BAO', doMoi:string, matHang:object, moc:string}}
 */
function phanLoaiThongBaoLech({ ngay, trucDung, theDayDu: dayDu = false, moTaKhach, moTaThongBao, chuong, moc = MOC_DANH_MUC, biThayThe = false } = {}) {
  const dm = doMoi(ngay, moc);
  const matHang = soSanhMatHang({ trucDung, theDayDu: dayDu, moTaKhach, moTaThongBao, chuong });
  const batSoat = !biThayThe && dm === 'MOI' && matHang.ketLuan === 'CUNG';
  // biThayThe false nghĩa là KHÔNG THẤY trong bảng thay thế, không phải đã kiểm là còn hiệu lực (L6).
  return { muc: batSoat ? 'BAT_SOAT_TB_MOI' : 'CANH_BAO', doMoi: dm, matHang, moc, biThayThe: Boolean(biThayThe) };
}

const _truc = new Map();
/**
 * Nhóm có nét ghi bằng chính tên hàng (định nghĩa CEO chốt 26/12/2026: tên chất, tên loài là chất liệu; tên nói luôn công dụng là công dụng): bộ cụm không đọc được tên đó trong mô tả hàng.
 * @param {object} the thẻ bản chất
 */
function coNetLaTenHang(the) {
  return Object.values((the && the.net) || {}).some((n) => Boolean(n.nguoiSoatThay && String(n.nguoiSoatThay.theo || '').startsWith('dinh-nghia:')));
}
/**
 * Thông tin thẻ của một nhóm 4 số cho luật dừng, đọc sổ tay qua bộ đọc sẵn có (lib/so-tay-gates.js#loadSoTay), có bộ nhớ đệm.
 * @returns {{trucDung:string[], theDayDu:boolean, netChuaThay:string[], chuaXep:number}|null} null khi nhóm chưa có sổ tay hoặc đọc lỗi
 */
function thongTinNhom(nhom, docSoTay) {
  const k = String(nhom == null ? '' : nhom).replace(/\D/g, '').slice(0, 4);
  if (k.length !== 4) return null;
  if (typeof docSoTay !== 'function' && _truc.has(k)) return _truc.get(k);
  let ra = null;
  try {
    // eslint-disable-next-line global-require
    const doc = typeof docSoTay === 'function' ? docSoTay : require('../so-tay-gates').loadSoTay;
    const soTay = doc(k);
    if (soTay) {
      const ten = soTay.cay && Array.isArray(soTay.cay.nut) && soTay.cay.nut[0] && soTay.cay.nut[0].id === k ? soTay.cay.nut[0].tenVi : null;
      const the = dungThe(k, soTay, { ...(ten ? { tenNhom: { idNut: `bieu:${k}`, nguyenVan: ten } } : {}), xacNhanKhongDung: napXacNhanKhongDung()[k] || {}, xacNhanCoDung: napXacNhanCoDung()[k] || {} });
      ra = { trucDung: trucNhomDung(the), theDayDu: theDayDu(the) && !coNetLaTenHang(the), netChuaThay: the.netChuaThay, chuaXep: the.chuaXep };
    }
  } catch { ra = null; }
  if (typeof docSoTay !== 'function') _truc.set(k, ra);
  return ra;
}
/** Trục dùng của một nhóm 4 số. @returns {string[]|null} null khi nhóm chưa có sổ tay hoặc đọc lỗi */
function trucDungCuaNhom(nhom, docSoTay) {
  const tt = thongTinNhom(nhom, docSoTay);
  return tt ? tt.trucDung : null;
}
function datLai() { _truc.clear(); }

module.exports = { doMoi, trucNhomDung, theDayDu, coNetLaTenHang, soSanhMatHang, phanLoaiThongBaoLech, thongTinNhom, trucDungCuaNhom, datLai, MOC_DANH_MUC };
