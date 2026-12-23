// lib/ban-chat/tach-thong-bao.js — tách mô tả hàng của một thông báo kết quả phân loại theo 5 nét bản chất (ADR-0023 mục 6).
// Tất định, 0 LLM. Thuần: nhận chuỗi, không đọc tệp.
//
// Cách tách: phần mô tả hàng của thông báo chép lại các mục của đơn đề nghị xác định trước mã số ("Tên thương mại",
// "Thành phần, cấu tạo, công thức hóa học", "Cơ chế hoạt động, cách thức sử dụng", "Hàm lượng tính trên trọng lượng",
// "Thông số kỹ thuật", "Quy trình sản xuất", "Công dụng theo thiết kế"). Mỗi mục ứng với một hay hai nét của thước.
// Mô-đun cắt văn bản theo các nhãn mục đó, rồi tìm thêm cụm giá trị và con số trong từng mục.
//
// Mô-đun KHÔNG kết luận hàng thuộc mã nào và KHÔNG đọc hiểu câu chữ: nó chỉ xếp chữ của thông báo vào đúng nét.
// Việc gán từng điều kiện của sổ tay là đúng hay sai vẫn cần người hoặc hai phiếu đọc (ADR-0007 mục 5).
//
// An toàn (quy tắc 6b): nhãn mục là chuỗi cố định, khuôn là phép hoặc phẳng; trần 20.000 ký tự đầu vào,
// 4.000 ký tự mỗi mục khi tìm số.
'use strict';

const { timGiaTriTrenTruc, timNetTrongLoiVan } = require('./net-trong-loi-van');
const { trichThongSoTuMoTa } = require('../tri-thuc/trich-thong-so.js');

const TRAN_VAN_BAN = 20000;
const TRAN_MUC = 4000;
const TRAN_CHU_TRA_VE = 400;

// id mục → nhãn (chữ thường, có dấu) và nét mà mục đó nói tới. `canHaiCham`: nhãn ngắn, dễ lẫn vào câu thường,
// chỉ nhận khi theo sau là dấu hai chấm. `khongGiu`: mục không tả bản chất hàng (mã hiệu, tên nhà sản xuất) — không trả chữ.
const MUC_DON = [
  { id: 'tenThuongMai', net: [], nhan: ['tên thương mại'], canHaiCham: true },
  { id: 'tenGoiTheoCauTao', net: ['congDung'], nhan: ['tên gọi theo cấu tạo, công dụng', 'tên gọi theo cấu tạo công dụng', 'tên gọi theo cấu tạo'] },
  { id: 'kyMaHieu', net: [], nhan: ['ký, mã hiệu, chủng loại', 'ký, mã hiệu, chung loại'], khongGiu: true },
  { id: 'nhaSanXuat', net: [], nhan: ['không có nhà sản xuất', 'nhà sản xuất'], khongGiu: true },
  { id: 'thanhPhanCauTao', net: ['chatLieu', 'dang'], nhan: ['thành phần, cấu tạo, công thức hóa học', 'thành phần cấu tạo, công thức hóa học', 'thành phần, cấu tạo'] },
  { id: 'chatLieu', net: ['chatLieu'], nhan: ['thành phần chính', 'chất liệu'], canHaiCham: true },
  { id: 'hamLuong', net: ['chatLieu'], nhan: ['hàm lượng tính trên trọng lượng'] },
  { id: 'coCheHoatDong', net: ['lamViec', 'congDung'], nhan: ['cơ chế hoạt động, cách thức sử dụng'] },
  { id: 'cachSuDung', net: ['congDung'], nhan: ['cách thức sử dụng', 'cách sử dụng', 'đối tượng sử dụng'], canHaiCham: true },
  { id: 'thongSoKyThuat', net: ['dang', 'lamViec'], nhan: ['thông số kỹ thuật'] },
  { id: 'kichThuoc', net: ['dang'], nhan: ['kích thước', 'trọng lượng', 'khối lượng', 'trạng thái vật lý', 'dạng bào chế'], canHaiCham: true },
  { id: 'quyTrinhSanXuat', net: ['cheBien'], nhan: ['quy trình sản xuất'] },
  { id: 'congDung', net: ['congDung'], nhan: ['công dụng theo thiết kế'] },
  { id: 'congDungNgan', net: ['congDung'], nhan: ['công dụng'], canHaiCham: true },
  { id: 'dongGoi', net: ['dang'], nhan: ['quy cách đóng gói'], canHaiCham: true },
];
const CAC_NET = ['chatLieu', 'dang', 'congDung', 'lamViec', 'cheBien'];

const NHAN_VE_MUC = new Map();
for (const m of MUC_DON) for (const n of m.nhan) NHAN_VE_MUC.set(n, m);
const thoat = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CAC_NHAN = [...NHAN_VE_MUC.keys()].sort((a, b) => b.length - a.length).map(thoat).join('|');
// Nhãn đứng đầu văn bản, hoặc sau một dấu ngắt mục (gạch, chấm, chấm phẩy, hai chấm, cộng) và tối đa ba khoảng trắng.
const RE_NHAN = new RegExp(`(?:^|[-–•+.;:]\\s{0,3})(${CAC_NHAN})\\s{0,3}(:?)`, 'giu');

// Trục của bộ trích thông số sẵn có → trục của thước 5 nét.
const TRUC_SO = {
  congSuat: 'lamViec.thongSoVanHanh', bieuKien: 'lamViec.thongSoVanHanh', dienAp: 'lamViec.thongSoVanHanh', dongDien: 'lamViec.thongSoVanHanh',
  tanSo: 'lamViec.thongSoVanHanh', luuLuong: 'lamViec.thongSoVanHanh', tocDo: 'lamViec.thongSoVanHanh', apSuat: 'lamViec.thongSoVanHanh',
  soPha: 'lamViec.thongSoVanHanh', capApSuatPN: 'lamViec.thongSoVanHanh',
  dai: 'dang.kichThuoc', khoiLuong: 'dang.kichThuoc', theTich: 'dang.kichThuoc', duongKinhDanhNghia: 'dang.kichThuoc',
};
// Con số phần trăm chỉ tính là hàm lượng khi nằm trong mục nói về thành phần.
const MUC_CO_HAM_LUONG = new Set(['hamLuong', 'thanhPhanCauTao', 'chatLieu']);

/** Cắt văn bản thành các mục theo nhãn. Trả mảng theo thứ tự xuất hiện; mục trùng id được nối lại. */
function tachMuc(vanBan) {
  const s = String(vanBan == null ? '' : vanBan).slice(0, TRAN_VAN_BAN).normalize('NFC');
  const moc = [];
  RE_NHAN.lastIndex = 0;
  for (const m of s.matchAll(RE_NHAN)) {
    const muc = NHAN_VE_MUC.get(m[1].toLowerCase());
    if (!muc) continue;
    if (muc.canHaiCham && m[2] !== ':') continue;
    moc.push({ muc, dau: m.index, sauNhan: m.index + m[0].length });
  }
  const gop = new Map();
  moc.forEach((x, i) => {
    const chu = s.slice(x.sauNhan, i + 1 < moc.length ? moc[i + 1].dau : s.length).replace(/\s+/g, ' ').trim();
    if (!chu) return;
    gop.set(x.muc.id, gop.has(x.muc.id) ? `${gop.get(x.muc.id)} | ${chu}` : chu);
  });
  return { toanVan: s, muc: gop, soNhan: moc.length };
}

function soTrongMuc(idMuc, chu) {
  const ra = [];
  let kq;
  try { kq = trichThongSoTuMoTa(chu.slice(0, TRAN_MUC)); } catch { return ra; }
  for (const t of (kq && kq.thongSoSo) || []) {
    const truc = t.truc === 'phanTram' ? (MUC_CO_HAM_LUONG.has(idMuc) ? 'chatLieu.thanhPhanHamLuong' : null) : TRUC_SO[t.truc];
    if (truc) ra.push({ truc, giaTri: t.giaTriChuan, donVi: t.donViChuan, loai: t.phanLoai || null });
  }
  return ra;
}

/**
 * @param {string} moTa phần mô tả hàng của thông báo
 * @param {{chuong?: string}} [them]
 * @returns {{soNhanMuc:number, coNhanMuc:boolean, muc:Object, net:Object}}
 *   net[<nét>] = { coChu, tuMuc:[id mục], truc: { [id trục]: { cum:[…], so:[…] } } }
 *   coChu = thông báo có chữ nói về nét đó (theo mục); không có nghĩa là đã đọc ra giá trị.
 */
function tachThongBao(moTa, them = {}) {
  const { toanVan, muc, soNhan } = tachMuc(moTa);
  const net = Object.fromEntries(CAC_NET.map((n) => [n, { coChu: false, tuMuc: [], truc: {} }]));
  const ghiTruc = (idNet, idTruc, khoa, giaTri) => {
    if (!idTruc.startsWith(`${idNet}.`)) return;
    const o = (net[idNet].truc[idTruc] ??= { cum: [], so: [] });
    if (khoa === 'cum') { for (const c of giaTri) if (!o.cum.includes(c)) o.cum.push(c); } else o.so.push(giaTri);
  };
  const coNhanMuc = [...muc.keys()].some((id) => NHAN_VE_MUC_ID.get(id).net.length > 0);
  const mucTra = {};
  if (coNhanMuc) {
    for (const [id, chu] of muc) {
      const dn = NHAN_VE_MUC_ID.get(id);
      if (!dn.khongGiu) mucTra[id] = { dai: chu.length, chu: chu.slice(0, TRAN_CHU_TRA_VE) };
      for (const idNet of dn.net) {
        net[idNet].coChu = true;
        net[idNet].tuMuc.push(id);
        for (const g of timGiaTriTrenTruc(chu.slice(0, TRAN_MUC), them)) ghiTruc(idNet, g.truc, 'cum', g.cum);
        for (const so of soTrongMuc(id, chu)) ghiTruc(idNet, so.truc, 'so', { giaTri: so.giaTri, donVi: so.donVi, loai: so.loai });
      }
    }
  } else {
    // Thông báo không chia mục (phần lớn bản trước 2023): chỉ biết nét nào có cụm chữ nhận ra được trong toàn văn.
    for (const g of timNetTrongLoiVan(toanVan.slice(0, TRAN_MUC), them)) {
      const idNet = g.truc.split('.')[0];
      net[idNet].coChu = true;
      if (!net[idNet].tuMuc.includes('toanVan')) net[idNet].tuMuc.push('toanVan');
    }
    for (const g of timGiaTriTrenTruc(toanVan.slice(0, TRAN_MUC), them)) ghiTruc(g.truc.split('.')[0], g.truc, 'cum', g.cum);
  }
  return { soNhanMuc: soNhan, coNhanMuc, muc: mucTra, net };
}

const NHAN_VE_MUC_ID = new Map(MUC_DON.map((m) => [m.id, m]));

module.exports = { tachThongBao, tachMuc, MUC_DON, CAC_NET };
