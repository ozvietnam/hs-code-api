// lib/tri-thuc/dau-ten.js — Hỏi tên nhóm trong biểu thuế và hai từ điển tên hàng đang có (data/thuc-the/, data/buoc-0/tu-dien/): tên khách gõ thuộc
// nhóm 4 số nào.
//
// Tiếng Việt đặt danh từ chính ở ĐẦU cụm: "áo thun cotton" là một loại áo thun, "túi đựng máy tính" là túi, không phải máy tính. Nên chỉ so từ đầu
// câu: lấy đoạn đầu dài nhất của tên khách mà từ điển có tên bắt đầu bằng đúng đoạn đó. Tên nằm giữa câu không bao giờ được tính.
// Mỗi tên trong từ điển là một phiếu cho nhóm của nó; tên càng sát đoạn khớp phiếu càng nặng. Nhiều cách đọc thì mỗi nhóm nhận đúng phần phiếu của mình.
// Chỉ xếp hạng nhóm, không chốt mã 8 số. Tất định, 0 LLM.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { boLoiRao } = require('./thuc-the');
const { tree } = require('../hs-tree');

const GOC = path.join(__dirname, '..', '..', 'data');
const boDau = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
// Dấu thanh gom về cuối từng tiếng: "thủy" và "thuỷ" là một.
const gomDau = (tu) => { const x = tu.normalize('NFD'); return x.replace(/\p{M}/gu, '') + (x.match(/\p{M}/gu) || []).sort().join(''); };
const tachTu = (s) => String(s || '').normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d));
const lietKe = (thuMuc, re) => (fs.existsSync(thuMuc) ? fs.readdirSync(thuMuc).filter((f) => re.test(f)).sort().map((f) => path.join(thuMuc, f)) : []);

const PHAN_ANH_EM = 0.4; // đo 26/12/2026: mức thấp nhất giữ đủ các nhóm giày trong năm dòng đầu; trên 4.521 tên tờ khai mẫu, có luật này thì hạng nhất thêm 2 tên, năm dòng đầu bớt 2 tên
let muc = null; // [{ khoa: tên bỏ dấu, dau: tên có dấu, soTu, nhom: [ma4] }], xếp theo khoa
function nap() {
  if (muc) return muc;
  const ds = [];
  const them = (ten, nhom, tenNhom = false) => {
    let tu = tachTu(ten);
    while (/^(?:các|những|loại)$/.test(tu[0] || '')) tu = tu.slice(1);
    const ma = [...new Set(nhom.map((x) => String(x || '').replace(/\D/g, '').slice(0, 4)))].filter((x) => /^(?!98|77)\d{4}$/.test(x));
    if (tu.length && ma.length) ds.push({ khoa: tu.map(boDau).join(' '), dau: tu.map(gomDau).join(' '), soTu: tu.length, nhom: ma, tenNhom });
  };
  // Tên nhóm trong biểu thuế: từng món kể trong đó cũng là một tên ("Xi măng poóc lăng, xi măng nhôm, …").
  for (const n of tree().nodes.values()) {
    if (n.cap === 4) for (const ve of String(n.tenVi || '').split(';')) {
      const manh = ve.split(/[,(]/); // chỉ mảnh đứng đầu vế chắc là tên món; mảnh giữa có thể là "vỏ", "sống" của "đã hoặc chưa bóc mai, vỏ, sống"
      for (const ten of new Set([ve, ...manh])) them(ten, [n.id], ten === ve || ten === manh[0]);
    }
  }
  for (const tep of lietKe(path.join(GOC, 'thuc-the'), /^\d{2}\.jsonl$/)) {
    for (const o of docJsonl(tep)) {
      const nhom = o.chot ? [o.chot.ma] : (o.thuoc || []).map((t) => t.nut);
      // Tên chính của nút biểu thuế là cả đường cha, bộ tìm trong biểu thuế đã đọc: chỉ lấy tên khác.
      if (o.quyTacTen !== 'DONG_BIEU_DUONG_CHA') them(o.ten, nhom);
      for (const x of o.tenKhac || []) if (!x.vaCham) them(x.ten, nhom);
    }
  }
  for (const tep of lietKe(path.join(GOC, 'buoc-0', 'tu-dien'), /\.jsonl$/)) {
    for (const o of docJsonl(tep)) for (const cum of o.cumGoc || []) them(cum, o.nhom4DoiChieu || []);
  }
  muc = ds.sort((a, b) => (a.khoa < b.khoa ? -1 : a.khoa > b.khoa ? 1 : 0));
  return muc;
}

/** Mọi tên trong từ điển bắt đầu bằng đúng đoạn `tu` (nguyên tiếng). Khách gõ có dấu thì phải đúng dấu. */
function tenBatDauBang(tu, coDau) {
  const ds = nap();
  const khoa = tu.map(boDau).join(' ');
  const dau = tu.map(gomDau).join(' ');
  const dung = (chu, dauDoan) => chu.startsWith(dauDoan) && (chu.length === dauDoan.length || chu[dauDoan.length] === ' ');
  let a = 0; let b = ds.length;
  while (a < b) { const g = (a + b) >> 1; if (ds[g].khoa < khoa) a = g + 1; else b = g; }
  const ra = [];
  for (; a < ds.length && ds[a].khoa.startsWith(khoa); a += 1) if (dung(ds[a].khoa, khoa) && (!coDau || dung(ds[a].dau, dau))) ra.push(ds[a]);
  return ra;
}

/**
 * Nhóm 4 số theo tên khách gõ: [{ ma4, diem }], điểm giảm dần, tổng điểm không quá 1.
 * diem = độ giống x phần phiếu của nhóm. Độ giống bằng 1 khi cả tên khách là phần đầu của một tên trong từ điển. Khách nói thêm ("áo thun cotton" khi từ
 * điển có "áo thun") thì trừ phần từ điển không biết; từ điển nói thêm chuyện khác ("thực phẩm chức năng" gặp "thực phẩm bổ sung dạng nước") thì trừ nữa.
 */
function nhomTheoTen(cau) {
  const goc = String(cau || '').slice(0, 300);
  const tu = tachTu((boLoiRao(goc)?.cau || goc).split(/[,;:(\n]/)[0]).slice(0, 12);
  const coDau = tu.some((w) => boDau(w) !== w);
  for (let n = tu.length; n >= Math.min(2, tu.length) && n > 0; n -= 1) {
    const ten = tenBatDauBang(tu.slice(0, n), coDau).filter((x) => n > 1 || x.soTu === 1); // "bàn" không phải "bàn chải"
    if (!ten.length) continue;
    const doGiong = n === tu.length ? 1 : (n / tu.length) * Math.max(...ten.map((x) => n / x.soTu));
    const phieu = new Map();
    let tong = 0;
    for (const x of ten) {
      // Một tên ghi nhiều nhóm: nhóm ghi trước nặng hơn (đo trên tờ khai: nhóm ghi đầu đúng gấp đôi nhóm ghi thứ hai).
      const chia = x.nhom.map((_, i) => 1 / (i + 1));
      const ca = chia.reduce((a, b) => a + b, 0);
      const nang = x.tenNhom ? 1 : n / x.soTu; // tên nhóm của biểu tả tiếp sau tên hàng ("Giày, dép có đế ngoài bằng…"): dài không phải là xa
      tong += nang;
      x.nhom.forEach((ma, i) => phieu.set(ma, (phieu.get(ma) || 0) + nang * (chia[i] / ca)));
    }
    // Từ điển biết ít nhóm hơn biểu thuế ("giày bảo hộ mũi thép" chỉ ghi 64.02): nhóm nào mà biểu gọi đúng tên món ở đầu câu ("Giày, dép…") thì được một phần phiếu.
    const cao = PHAN_ANH_EM * Math.max(...phieu.values());
    for (let k = n; k > 0; k -= 1) {
      const goiTen = tenBatDauBang(tu.slice(0, k), coDau).filter((x) => x.tenNhom && x.soTu === k).flatMap((x) => x.nhom);
      if (new Set(goiTen.map((ma) => ma.slice(0, 2))).size !== 1) continue; // "máy" mở đầu tên nhóm ở nhiều Chương: chữ chung, không phải tên món
      for (const ma of goiTen) { const thieu = cao - (phieu.get(ma) || 0); if (thieu > 0) { phieu.set(ma, cao); tong += thieu; } }
    }
    return [...phieu].map(([ma4, p]) => ({ ma4, diem: doGiong * (p / tong) })).sort((a, b) => (b.diem - a.diem) || (a.ma4 < b.ma4 ? -1 : 1));
  }
  return [];
}

module.exports = { nhomTheoTen };
