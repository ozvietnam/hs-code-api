// lib/tri-thuc/chia-doi-tb-tchq.js — Bộ thử sạch (#2986): chia cố định kho thông báo phân loại thành hai nửa.
//
//   nửa DUC : được phép làm nguồn đúc từ điển / tên bổ trợ cho thực thể (#2987);
//   nửa THU : chỉ để đo, KHÔNG BAO GIỜ được đúc. Cổng scripts/test-bo-thu-sach.mjs đỏ khi kho thực thể hoặc từ điển Bước 0
//             dẫn một thông báo thuộc nửa này.
//
// Đây là NƠI DUY NHẤT quyết định một thông báo thuộc nửa nào; script đúc và script đo cùng gọi vào đây.
// Quy tắc chia tất định theo SỐ THÔNG BÁO (mọi bản ghi cùng số luôn cùng nửa), không phụ thuộc thứ tự hay kích cỡ kho,
// nên thông báo mới nạp về sau tự có nửa của nó mà không phải sửa tệp nào.
//
// Mô-đun thuần: không đọc tệp, không mạng, không LLM. Người gọi tự nạp data/precedents.json rồi truyền vào.
'use strict';

const crypto = require('node:crypto');

const PHIEN_BAN = 'chia-doi-tb-tchq@1';
// Đổi muối là đổi cách chia: nửa THU cũ sẽ lẫn sang nửa DUC. Không đổi sau khi đã có bản đúc đầu tiên.
const MUOI = 'hs-code-api:bo-thu-sach:2986';

// 50 ca của tests/bo-50-ca-tb-tchq.json là bộ thử cố định có từ trước (47 số văn bản): chúng luôn thuộc nửa THU.
// scripts/test-bo-thu-sach.mjs đối chiếu danh sách này với tệp bộ 50 ca.
const EP_NUA_THU = Object.freeze([
  '08/TCHQ-TXNK', '1030/TCHQ-TXNK', '11484/TCHQ-TXNK', '1252/TB-TCHQ', '1504/TB-TCHQ', '16238/TB-CHQ', '17752/TB-CHQ',
  '1864/TCHQ-TXNK', '2039/TCHQ-TXNK', '2307/TB-TCHQ', '2342/TB-TCHQ', '2383/TCHQ-TXNK', '2450/TCHQ-TXNK', '2909/TCHQ-TXNK',
  '2943/TCHQ-TXNK', '2958/TB-TCHQ', '307/TB-TCHQ', '3291/TB-TCHQ', '346/TCHQ-TXNK', '3552/TCHQ-TXNK', '4198/TCHQ-TXNK',
  '438/TB-TCHQ', '4410/TB-TCHQ', '4548/TCHQ-TXNK', '459/TB-TCHQ', '4764/TCHQ-TXNK', '482/CHQ-NVTHQ', '4935/TB-TCHQ',
  '4940/TB-TCHQ', '4941/TB-TCHQ', '5039/TCHQ-TXNK', '5048/TB-TCHQ', '5095/TB-TCHQ', '553/TCHQ-TXNK', '554/TB-TCHQ',
  '571/TB-TCHQ', '5722/TB-TCHQ', '5725/TCHQ-TXNK', '5950/CHQ-NVTHQ', '5987/TB-TCHQ', '6629/TB-TCHQ', '6915/TCHQ-TXNK',
  '7167/TB-TCHQ', '7840/TB-TCHQ', '860/TB-TCHQ', '918/TB-TCHQ', '983/TB-TCHQ',
]);

/** Chuẩn hoá số thông báo để so và băm: bỏ khoảng trắng, viết hoa. Rỗng nếu không có số. */
function chuanSoThongBao(so) {
  return String(so == null ? '' : so).normalize('NFC').replace(/\s+/g, '').toUpperCase();
}

const TAP_EP_THU = new Set(EP_NUA_THU.map(chuanSoThongBao));

/** 'DUC' | 'THU' theo số thông báo; null khi không có số (bản ghi đó không dùng được cho cả hai việc). */
function nuaCuaSo(so) {
  const s = chuanSoThongBao(so);
  if (!s) return null;
  if (TAP_EP_THU.has(s)) return 'THU';
  const bam = crypto.createHash('sha256').update(`${MUOI}|${s}`).digest();
  return (bam[0] & 1) === 0 ? 'DUC' : 'THU';
}

// Khuôn nhận diện bản ghi không có mô tả hàng để đọc. Mỗi khuôn là chuỗi cố định có neo, không lượng từ lồng nhau.
const KHUON_KHONG_MO_TA = [
  /^\[SKIP/i, // "[SKIP: theo phụ lục đính kèm - không có data mô tả]"
  /^Hàng hóa thuộc nhóm \d{4} - xem /i, // "Hàng hóa thuộc nhóm 2008 - xem TB-TCHQ 1713/TB-TCHQ để biết chi tiết kỹ thuật"
  /^\(?(?:chi tiết )?theo phụ lục đính kèm/i, // "(Chi tiết theo phụ lục đính kèm) - (…)", "Theo phụ lục đính kèm."
  /của tờ khai \(chi tiết theo phụ lục đính kèm\)/i, // "5, 8 của tờ khai (chi tiết theo phụ lục đính kèm) - …"
];
const KHUON_TIEU_DE_VAN_BAN = /^Thông báo \d+\/TB-T?CHQ /i; // tiêu đề văn bản, không phải mô tả hàng
const KHUON_NUOC_NGOAI = /^CBP CROSS /;
const DAI_TOI_THIEU = 8;

/**
 * Lý do một bản ghi của kho thông báo không dùng được làm ca thử (và không nên làm nguồn đúc); null nếu dùng được.
 *   KHONG_SO | NUOC_NGOAI | TRONG | KHONG_MO_TA | TIEU_DE_VAN_BAN
 */
function lyDoBanGhiHong(banGhi) {
  const o = banGhi || {};
  if (!chuanSoThongBao(o.tbTchqNumber)) return 'KHONG_SO';
  const ten = String(o.productName == null ? '' : o.productName).normalize('NFC').replace(/\s+/g, ' ').trim();
  const nguon = String(o.sourceType || '');
  if ((o.country && o.country !== 'VN') || (nguon && nguon !== 'TB-TCHQ') || KHUON_NUOC_NGOAI.test(ten)) return 'NUOC_NGOAI';
  if (ten.length < DAI_TOI_THIEU) return 'TRONG';
  if (KHUON_KHONG_MO_TA.some((k) => k.test(ten))) return 'KHONG_MO_TA';
  if (KHUON_TIEU_DE_VAN_BAN.test(ten)) return 'TIEU_DE_VAN_BAN';
  return null;
}

function chuanTen(s) {
  return String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Phân loại toàn kho (đối tượng của data/precedents.json: khoá mã 4/6/8 số -> mảng bản ghi).
 * Trả { phienBan, thongKe, ca } với `ca` là các ca thử SẠCH của nửa THU:
 *   - cùng số thông báo + cùng mô tả nằm dưới nhiều khoá mã thì gộp thành một ca, nhomDung là hợp các nhóm 4 số;
 *   - bỏ bản ghi hỏng (đếm theo lý do);
 *   - bỏ ca có mô tả trùng nguyên văn với một bản ghi của nửa DUC (đúc nửa DUC là lộ đáp án ca đó).
 * Thứ tự `ca` ổn định (xếp theo id) để lấy mẫu --buoc cho ra cùng một tập mỗi lần chạy.
 */
function phanLoaiKho(kho) {
  const thongKe = {
    banGhi: 0, soThongBao: 0, nuaDuc: 0, nuaThu: 0,
    hong: { KHONG_SO: 0, NUOC_NGOAI: 0, TRONG: 0, KHONG_MO_TA: 0, TIEU_DE_VAN_BAN: 0 },
    thuTrungTenNuaDuc: 0, caThuSach: 0,
  };
  const soDaGap = new Set();
  const tenNuaDuc = new Set();
  const gop = new Map();
  for (const khoa of Object.keys(kho || {}).sort()) {
    if (!/^\d{4,8}$/.test(khoa)) continue;
    for (const o of (Array.isArray(kho[khoa]) ? kho[khoa] : [])) {
      thongKe.banGhi += 1;
      const so = chuanSoThongBao(o && o.tbTchqNumber);
      const nua = nuaCuaSo(so);
      if (so && !soDaGap.has(so)) { soDaGap.add(so); thongKe.soThongBao += 1; }
      if (nua === 'DUC') thongKe.nuaDuc += 1;
      if (nua === 'THU') thongKe.nuaThu += 1;
      const hong = lyDoBanGhiHong(o);
      if (hong) { thongKe.hong[hong] += 1; continue; }
      const ten = chuanTen(o.productName);
      if (nua === 'DUC') { tenNuaDuc.add(ten); continue; }
      const id = `${so}|${ten}`;
      if (!gop.has(id)) gop.set(id, { so, ten: String(o.productName).normalize('NFC').replace(/\s+/g, ' ').trim(), tenChuan: ten, nhom: new Set(), khoa: [] });
      const g = gop.get(id);
      g.nhom.add(khoa.slice(0, 4));
      g.khoa.push(khoa);
    }
  }
  const ca = [];
  for (const g of gop.values()) {
    if (tenNuaDuc.has(g.tenChuan)) { thongKe.thuTrungTenNuaDuc += 1; continue; }
    ca.push({ id: `${g.khoa[0]}:${g.so}`, so: g.so, ten: g.ten, nhomDung: [...g.nhom].sort() });
  }
  ca.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : (a.ten < b.ten ? -1 : a.ten > b.ten ? 1 : 0)));
  // Một thông báo có thể phân loại nhiều mặt hàng dưới cùng một mã: đánh số để id không trùng.
  for (let i = 1, lan = 1; i < ca.length; i += 1) {
    if (ca[i].id.split('#')[0] === ca[i - 1].id.split('#')[0]) { lan += 1; ca[i].id = `${ca[i].id}#${lan}`; } else lan = 1;
  }
  thongKe.caThuSach = ca.length;
  return { phienBan: PHIEN_BAN, thongKe, ca };
}

// Số văn bản viết trong chữ, dạng "1713/TB-TCHQ", "6523/TCHQ-TXNK", "356/TB-CHQ" (để cổng soát tìm dẫn chiếu trong kho đúc).
// Mọi lượng từ đều có trần độ dài, không lồng nhau. Khuôn này bắt cả số văn bản khác (thông tư, quyết định): người gọi phải
// đối chiếu với tập số thông báo có thật trong kho trước khi kết luận.
const KHUON_SO_TRONG_CHU = /\b\d{1,6}\/[A-Z]{2,5}-[A-Z]{2,6}\b/gi;

/** Mọi số thông báo xuất hiện trong một đoạn chữ, đã chuẩn hoá, không lặp. */
function rutSoThongBao(chu) {
  const ra = new Set();
  for (const m of String(chu == null ? '' : chu).matchAll(KHUON_SO_TRONG_CHU)) ra.add(chuanSoThongBao(m[0]));
  return [...ra];
}

const KHUON_NUT_TB = /\btb:[0-9A-Za-z._:-]{1,60}/g;

/**
 * Cổng chống rò: tìm trong một đoạn chữ (nội dung tệp của kho đúc) mọi dẫn chiếu tới thông báo thuộc nửa THU.
 *   soThuocKho : Set số thông báo (đã chuẩn hoá) có thật trong kho — chỉ số nằm trong tập này mới bị xét;
 *   nutSangSo  : Map id nút "tb:…" của data/luat-goc/thong-bao.jsonl -> số thông báo.
 * Trả mảng số thông báo nửa THU bị dẫn (không lặp). Rỗng nghĩa là sạch.
 */
function timDanNuaThu(chu, { soThuocKho, nutSangSo } = {}) {
  const vanBan = String(chu == null ? '' : chu);
  const ra = new Set();
  for (const so of rutSoThongBao(vanBan)) {
    if (soThuocKho && soThuocKho.has(so) && nuaCuaSo(so) === 'THU') ra.add(so);
  }
  if (nutSangSo && vanBan.includes('tb:')) {
    for (const m of vanBan.matchAll(KHUON_NUT_TB)) {
      const so = chuanSoThongBao(nutSangSo.get(m[0]));
      if (so && nuaCuaSo(so) === 'THU') ra.add(so);
    }
  }
  return [...ra].sort();
}

module.exports = {
  PHIEN_BAN, EP_NUA_THU, chuanSoThongBao, nuaCuaSo, lyDoBanGhiHong, phanLoaiKho, rutSoThongBao, timDanNuaThu,
};
