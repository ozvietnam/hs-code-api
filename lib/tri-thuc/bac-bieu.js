// lib/tri-thuc/bac-bieu.js — cây Biểu thuế (kể cả nút tiêu đề quốc gia :tdN) cho kiểm bậc & loại trừ anh em (Quy tắc 6, ADR-0004).
// Tệp nhỏ, chỉ đọc trực tiếp data/luat-goc/bieu.jsonl + ghim-toa-do (KHÔNG kéo lib/do-thi/ hay loai-tru) để cửa vào Cổng dùng an toàn.
'use strict';
const path = require('node:path');
const { chu } = require('./ghim-toa-do');
const khoTep = require('../kho-tep');

const TEP_BIEU = path.join(__dirname, '..', '..', 'data', 'luat-goc', 'bieu.jsonl');
const REL_BIEU = 'luat-goc/bieu.jsonl';
const TOAN_CUC = { toanCuc: true };
let CAY_BIEU = null;
let CON_BIEU = null;
let HONG_BIEU = null;

// Dựng cây vào biến cục bộ và chỉ gán bộ đệm SAU khi đã đọc trọn tệp: lần đọc hỏng (lỗi đọc, thiếu tệp) không được lưu,
// nên lần gọi sau đọc lại thay vì thấy mãi một cây rỗng. Thiếu tệp vẫn trả cây rỗng như cũ, chỉ là không lưu.
function cayBieu() {
  if (CAY_BIEU) return CAY_BIEU;
  const cay = new Map();
  const con = new Map();
  if (!khoTep.coTep(REL_BIEU, TEP_BIEU, TOAN_CUC)) return cay;
  let dongHong = 0;
  for (const dong of khoTep.docTep(REL_BIEU, TEP_BIEU, TOAN_CUC).split('\n')) {
    if (!dong.trim()) continue;
    try {
      const o = JSON.parse(dong);
      if (!o || !o.id) { dongHong += 1; continue; }
      const ma = o.id.startsWith('bieu:') ? o.id.slice(5) : o.id;
      cay.set(o.id, {
        id: o.id,
        ma,
        cha: o.cha || null,
        loaiKhac: Boolean(o.loaiKhac),
        phamViTru: Array.isArray(o.phamViTru) ? o.phamViTru : [],
        cap: o.cap || null,
      });
      if (o.cha) {
        let ds = con.get(o.cha);
        if (!ds) {
          ds = [];
          con.set(o.cha, ds);
        }
        ds.push(o.id);
      }
    } catch { dongHong += 1; /* dòng hỏng vẫn bỏ qua như cũ, nhưng được đếm: xem dauHongBieu */ }
  }
  const chaLac = [];
  for (const [id, n] of cay) if (n.cha && !cay.has(n.cha)) chaLac.push(id);
  CAY_BIEU = cay;
  CON_BIEU = con;
  HONG_BIEU = { dongHong, chaLac };
  return CAY_BIEU;
}

/** Chuẩn hoá mã nút biểu (2–10 chữ số, kèm :tdN nhiều tầng nếu có), bỏ tiền tố "bieu:" và dấu chấm ở phần số. */
function chuanMaBieu(x) {
  const raw = String(x ?? '').trim().replace(/^bieu:/, '');
  if (!raw) return null;
  const i = raw.indexOf(':td');
  const dau = (i >= 0 ? raw.slice(0, i) : raw).replace(/[.\s]/g, '');
  const duoi = i >= 0 ? raw.slice(i).replace(/\s+/g, '') : '';
  const ma = dau + duoi;
  return (/^(\d{2,10}(?::td\d+)*)$/.exec(ma) || [])[1] || null;
}

/** Chuẩn hoá mã nút cho goiBac({ nut }): tối thiểu 4 chữ số đầu, chấp nhận nút :tdN nhiều tầng (từ chối mã chương 2 số). */
function chuanMaNut(x) {
  const ma = chuanMaBieu(x);
  return ma && /^\d{4,10}(?::td\d+)*$/.test(ma) ? ma : null;
}

/** Siêu dữ liệu một nút biểu trong data/luat-goc/bieu.jsonl: { id, ma, cha, loaiKhac, phamViTru, cap } hoặc null. */
function thongTinNutBieu(idOrMa) {
  const ma = chuanMaBieu(idOrMa);
  return ma ? (cayBieu().get(`bieu:${ma}`) || null) : null;
}

/** Kiểm tra nút `sau` có nằm dưới nút `truoc` trên cây cha thực của Biểu thuế hay không (hỗ trợ cả :tdN và Chương 98). */
function laConChauBieu(truoc, sau) {
  const maTruoc = chuanMaBieu(truoc);
  const maSau = chuanMaBieu(sau);
  if (!maTruoc || !maSau || maTruoc === maSau) return false;
  const idTruoc = `bieu:${maTruoc}`;
  const idSau = `bieu:${maSau}`;
  const cay = cayBieu();
  if (cay.has(idSau)) {
    let cur = cay.get(idSau).cha;
    let buoc = 0;
    while (cur && buoc < 16) {
      if (cur === idTruoc) return true;
      cur = cay.get(cur)?.cha || null;
      buoc += 1;
    }
    return false;
  }
  return !maTruoc.includes(':') && !maSau.includes(':') && maSau.length > maTruoc.length && maSau.startsWith(maTruoc);
}

/** Nút biểu trung gian (5..7 số hoặc tiêu đề quốc gia :tdN, có trong kho luật) nằm giữa `truoc` và `m` theo chuỗi cha từ trên xuống. */
function nutBiBoQua(truoc, m) {
  const ra = [];
  const maTruoc = chuanMaBieu(truoc);
  const maSau = chuanMaBieu(m);
  if (!maTruoc || !maSau || maTruoc === maSau) return ra;
  const idTruoc = `bieu:${maTruoc}`;
  const idSau = `bieu:${maSau}`;
  const cay = cayBieu();
  if (cay.has(idSau)) {
    const giua = [];
    let cur = cay.get(idSau).cha;
    let buoc = 0;
    while (cur && cur !== idTruoc && buoc < 16) {
      if (chu(cur) != null) giua.push(cur);
      cur = cay.get(cur)?.cha || null;
      buoc += 1;
    }
    return cur === idTruoc ? giua.reverse() : ra;
  }
  if (maTruoc.includes(':') || maSau.includes(':')) return ra;
  for (let n = maTruoc.length + 1; n < maSau.length; n++) {
    const x = maSau.slice(0, n);
    if (x.startsWith(maTruoc) && chu(`bieu:${x}`) != null) ra.push(`bieu:${x}`);
  }
  return ra;
}

/** Danh sách id các nút con trực tiếp của `idOrMa` theo thứ tự trong data/luat-goc/bieu.jsonl. */
function conTrucTiepBieu(idOrMa) {
  const ma = chuanMaBieu(idOrMa);
  if (!ma) return [];
  cayBieu();
  // CON_BIEU chỉ có sau một lần đọc trọn tệp; chưa có (thiếu tệp) thì không có con nào, như cây rỗng trước đây.
  return [...((CON_BIEU && CON_BIEU.get(`bieu:${ma}`)) || [])];
}

/**
 * Dấu hỏng của tệp Biểu ở lần đọc đang lưu: dongHong = số dòng không đọc được hoặc không có id; chaLac = id các nút mà cha không
 * còn trong tệp. Chưa đọc được tệp (thiếu tệp) thì null. Các bậc dưới vẫn bỏ qua dòng hỏng như cũ; bậc gốc và bậc Chương dùng
 * dấu này để báo lỗi kho.
 */
function dauHongBieu() {
  cayBieu();
  return HONG_BIEU;
}

function datLai() { CAY_BIEU = null; CON_BIEU = null; HONG_BIEU = null; }

/** Danh sách id mọi nút của Biểu thuế (`bieu:<mã>`), theo thứ tự trong data/luat-goc/bieu.jsonl. */
function danhSachNutBieu() {
  return [...cayBieu().keys()];
}

module.exports = { nutBiBoQua, chuanMaBieu, chuanMaNut, thongTinNutBieu, laConChauBieu, conTrucTiepBieu, danhSachNutBieu, dauHongBieu, datLai };
