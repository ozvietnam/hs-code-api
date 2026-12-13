// lib/tri-thuc/gom-so-vong.js — Vòng học tự động, nhịp 2 "GOM" (#2988).
//
// Đọc các dòng sổ vòng (lib/tri-thuc/so-vong.js) của một quãng thời gian và trả hai thứ:
//   1. hangChoNguDem : danh sách tên hàng ẩn danh, đúng khuôn đầu vào của lò Ngủ đêm ({ id, tenHang, goiYChuyenGia? },
//      lib/tri-thuc/ngu-dem.js). Lò Ngủ đêm tự quyết: đồng thuận có câu luật ghim được thì thành tên bổ trợ, còn lại vào
//      hàng chờ soát. Mô-đun này KHÔNG đúc gì, không ghi kho thực thể.
//   2. bangLoHong    : đếm theo tín hiệu thiếu và theo chương, kèm các mô tả lặp lại nhiều nhất mà kho chưa có cầu nối.
//      Đây là câu trả lời cho "tuần tới bổ sung dữ liệu gì".
// Đáp án đã có người xác nhận (phản hồi sửa mã) đi kèm làm goiYChuyenGia: lò Ngủ đêm chỉ dùng nó để phát hiện lệch và đưa
// vào hàng chờ soát, không tự biến mã khách sửa thành từ điển.
// Mô-đun thuần: không đọc tệp, không mạng, không LLM.
'use strict';

const crypto = require('node:crypto');
const { cheChuKhach } = require('./so-vong');

const chuanKhoa = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const maBam = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

/**
 * @param {object[]} dong    các dòng sổ vòng
 * @param {object}   [tuy]
 * @param {object[]} [tuy.phanHoi]  dòng phản hồi sửa mã (data/feedback.jsonl): { correctedHsCode, input: { nameVi } }
 * @param {number}   [tuy.soMoTaDau=30]  số mô tả lặp nhiều nhất đưa vào bảng lỗ hổng
 */
function gomSoVong(dong, { phanHoi = [], soMoTaDau = 30 } = {}) {
  const ds = Array.isArray(dong) ? dong.filter((d) => d && typeof d === 'object') : [];
  const thongKe = { soVong: ds.length, coChu: 0, khongChu: 0, moTaKhacNhau: 0, tuPhanHoi: 0 };
  const theoTinHieu = {};
  const theoChuong = {}; // chương của nhóm đứng đầu -> { soVong, <tín hiệu>: n }
  const moTa = new Map(); // khoá chuẩn -> { tenHang, soLan, tinHieu:Set, dauBang:Map(ma4->n) }

  for (const d of ds) {
    const tinHieu = Array.isArray(d.tinHieu) ? d.tinHieu.map(String) : [];
    for (const t of tinHieu) theoTinHieu[t] = (theoTinHieu[t] || 0) + 1;
    const dau = Array.isArray(d.ungVien) && d.ungVien[0] ? String(d.ungVien[0].ma4 || '') : '';
    const ch = /^\d{4}$/.test(dau) ? dau.slice(0, 2) : 'khong-ro';
    if (!theoChuong[ch]) theoChuong[ch] = { soVong: 0 };
    theoChuong[ch].soVong += 1;
    for (const t of tinHieu) theoChuong[ch][t] = (theoChuong[ch][t] || 0) + 1;
    if (d.coChu && typeof d.moTa === 'string' && d.moTa.trim().length >= 2) {
      thongKe.coChu += 1;
      const ten = cheChuKhach(d.moTa); // che lại lần nữa: sổ cũ hoặc sổ do nguồn khác ghi vẫn sạch
      const k = chuanKhoa(ten);
      if (!moTa.has(k)) moTa.set(k, { tenHang: ten, soLan: 0, tinHieu: new Set(), dauBang: new Map() });
      const m = moTa.get(k);
      m.soLan += 1;
      for (const t of tinHieu) m.tinHieu.add(t);
      if (dau) m.dauBang.set(dau, (m.dauBang.get(dau) || 0) + 1);
    } else thongKe.khongChu += 1;
  }
  thongKe.moTaKhacNhau = moTa.size;

  // Đáp án đã xác nhận: tên hàng trong phản hồi sửa mã -> mã 8 số người sửa chọn.
  const dapAn = new Map();
  for (const p of Array.isArray(phanHoi) ? phanHoi : []) {
    const ma = String((p && p.correctedHsCode) || '').replace(/\D/g, '');
    const ten = p && p.input && (p.input.nameVi || p.input.titleVi || p.input.name);
    if (!/^\d{8}$/.test(ma) || !ten) continue;
    const tenSach = cheChuKhach(ten);
    if (tenSach.length < 2) continue;
    dapAn.set(chuanKhoa(tenSach), { tenHang: tenSach, ma });
  }

  const uuTien = (m) => (m.tinHieu.has('KHONG_UNG_VIEN') ? 3 : 0) + (m.tinHieu.has('KHONG_TEN_KHOP_KHO') ? 2 : 0) + (m.tinHieu.has('CAC_CACH_DOC_LECH') ? 1 : 0);
  const xep = [...moTa.entries()].sort((a, b) => (uuTien(b[1]) - uuTien(a[1])) || (b[1].soLan - a[1].soLan) || (a[0] < b[0] ? -1 : 1));
  const hangChoNguDem = [];
  const daCo = new Set();
  for (const [k, m] of xep) {
    const da = dapAn.get(k);
    hangChoNguDem.push({ id: `sv-${maBam(k)}`, tenHang: m.tenHang, ...(da ? { goiYChuyenGia: da.ma } : {}) });
    daCo.add(k);
  }
  for (const [k, da] of dapAn) {
    if (daCo.has(k)) continue;
    thongKe.tuPhanHoi += 1;
    hangChoNguDem.push({ id: `ph-${maBam(k)}`, tenHang: da.tenHang, goiYChuyenGia: da.ma });
  }

  const thieuCauNoi = xep.filter(([, m]) => m.tinHieu.has('KHONG_UNG_VIEN') || m.tinHieu.has('KHONG_TEN_KHOP_KHO'))
    .slice(0, soMoTaDau)
    .map(([, m]) => ({ tenHang: m.tenHang, soLan: m.soLan, tinHieu: [...m.tinHieu].sort(), nhomDauBang: [...m.dauBang.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([ma4]) => ma4) }));
  const chuongXep = Object.entries(theoChuong)
    .map(([chuong, v]) => ({ chuong, ...v, soThieu: (v.KHONG_UNG_VIEN || 0) + (v.KHONG_TEN_KHOP_KHO || 0) }))
    .sort((a, b) => (b.soThieu - a.soThieu) || (b.soVong - a.soVong) || (a.chuong < b.chuong ? -1 : 1));

  return { thongKe, hangChoNguDem, bangLoHong: { theoTinHieu, theoChuong: chuongXep, thieuCauNoi } };
}

module.exports = { gomSoVong };
