// lib/tri-thuc/bac-bieu.js — nút biểu trung gian giữa hai bước của vết (Quy tắc 6, ADR-0004: từng cấp gạch).
// Tệp nhỏ, chỉ nạp ghim-toa-do (không kéo bảng cạnh) để cửa vào Cổng dùng được mà không nạp loai-tru.
'use strict';
const { chu } = require('./ghim-toa-do');

/** Nút biểu trung gian (5..7 số, có trong kho luật) nằm giữa `truoc` và `m` trên cùng đường mã: truoc.length < X.length < m.length, m bắt đầu bằng X. */
function nutBiBoQua(truoc, m) {
  const ra = [];
  if (!truoc || !m) return ra;
  for (let n = truoc.length + 1; n < m.length; n++) {
    const x = m.slice(0, n);
    if (x.startsWith(truoc) && chu(`bieu:${x}`) != null) ra.push(`bieu:${x}`);
  }
  return ra;
}

module.exports = { nutBiBoQua };
