// lib/ban-chat/chu-giai-goi-nhom.js — một câu luật có nói tới nhóm này không: cùng Phần, hay gọi đích danh số nhóm. Thuần, 0 LLM.
'use strict';

const { CHUONG_SANG_PHAN } = require('../do-thi/dan-chieu.js');
const soNhom = (a, b) => `${a}${b}`;

/** Các nhóm 4 số mà câu luật gọi tên: "84.56", hoặc nằm giữa "84.56 đến 84.65". */
function doanNhomDuocGoi(chu) {
  const s = String(chu == null ? '' : chu); const doan = [];
  for (const m of s.matchAll(/(\d{2})\.(\d{2}) (?:đến|tới) (?:nhóm )?(\d{2})\.(\d{2})(?!\d)/g)) doan.push([soNhom(m[1], m[2]), soNhom(m[3], m[4])]);
  for (const m of s.matchAll(/(?<![\d.])(\d{2})\.(\d{2})(?!\d)/g)) doan.push([soNhom(m[1], m[2]), soNhom(m[1], m[2])]);
  return doan;
}
const goiTenNhom = (chu, nhom) => doanNhomDuocGoi(chu).some(([a, b]) => String(nhom) >= a && String(nhom) <= b);
const phanCuaNhom = (nhom) => CHUONG_SANG_PHAN[String(nhom).slice(0, 2)] || null;

/**
 * Câu luật mang mã nút `id` có áp cho `nhom` không: chú giải của chính Chương hoặc Phần chứa nhóm;
 * câu tự ghi áp cho toàn bộ Danh mục; hoặc câu ở nơi khác (Chương khác, Phần khác, tên nhóm khác) gọi đích danh nhóm này.
 */
function chuGiaiApCho(id, chu, nhom) {
  const n = String(nhom); let m;
  if ((m = /^chuong:(\d{2}):cg:/.exec(id)) && m[1] === n.slice(0, 2)) return true;
  if ((m = /^phan:([IVX]+):cg:/.exec(id)) && m[1] === phanCuaNhom(n)) return true;
  if ((m = /^bieu:(\d{4})\d{0,4}$/.exec(id))) return m[1] !== n && (goiTenNhom(chu, n) || (m[1].slice(0, 2) === n.slice(0, 2) && /Chương này/u.test(chu)));
  return /^(chuong:\d{2}|phan:[IVX]+):cg:/.test(id) && (/trong toàn bộ danh mục/i.test(chu) || goiTenNhom(chu, n));
}

module.exports = { doanNhomDuocGoi, goiTenNhom, phanCuaNhom, chuGiaiApCho };
