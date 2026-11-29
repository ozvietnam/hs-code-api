// lib/tri-thuc/cua-vao-cong.js — Móng v2 khâu 1 (M-87): đóng gói cửa vào cho Cổng / LLM của khách.
// Hướng A (thực thể + câu luật nhắc tên) → gói gọn ≤ 8 KB, có nguyên văn câu luật (đọc theo toạ độ M-31).
// Không kết luận thay LLM: trả mã đã chốt CHỈ khi thực thể có chot (hai hướng khớp, trích đã ghim), kèm điều kiện luật để LLM tự đối chiếu với mô tả.
'use strict';
const { cuaVao } = require('./thuc-the');
const { chu } = require('./ghim-toa-do');

const TRAN = 8 * 1024;
const cat = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };

function timTriThuc(q, { gioiHan = 5, dai = 320 } = {}) {
  const r = cuaVao(String(q || '').normalize('NFC').trim(), { gioiHan: 20 });
  const thucThe = (r.thucThe || []).slice(0, gioiHan).map((e) => ({
    id: e.id, ten: e.ten, lopKhop: e.lopKhop, vaCham: !!e.vaCham,
    canhBao: e.vaCham ? 'Tên khác bổ trợ trùng tên luật của hàng khác — đọc câu luật trước khi dùng.' : undefined,
    thuoc: (e.thuoc || []).map((t) => ({ nut: t.nut, cau: t.cau, dieuKien: t.dieuKien || null, nguyenVan: cat(chu(t.cau), dai) })),
    chot: e.chot ? { ma: e.chot.ma, cap: e.chot.cap, kiemCheo: e.chot.kiemCheo,
      canCu: (e.chot.vet || []).flatMap((v) => (v.trich || []).map((t) => ({ bac: v.bac, id: t.id, cau: cat(t.cau, dai) }))) } : null,
  }));
  const cau = (r.cau || []).slice(0, 10).map((c) => ({ id: c.id, nut: c.nut, lop: c.lop, kieuKhop: c.kieuKhop, nguyenVan: cat(c.chu || chu(c.id), dai) }));
  const ra = {
    cheDo: 'tri_thuc', cum: r.cum, thucThe, cau,
    huongDan: thucThe.some((e) => e.chot)
      ? 'Có thực thể đã chốt mã: đối chiếu điều kiện (dieuKien) với mô tả hàng; khớp thì dùng mã kèm canCu, không khớp thì đi từng bậc từ nút trong thuoc.'
      : 'Chưa có mã chốt: đi từng bậc 4 → 6 → 8 từ các nút trong thuoc/cau, đọc dòng cùng cấp, chọn theo câu luật nguyên văn.',
  };
  // trần 8 KB: bớt câu, rồi bớt thực thể
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.cau.length) ra.cau.pop();
  while (Buffer.byteLength(JSON.stringify(ra)) > TRAN && ra.thucThe.length > 1) ra.thucThe.pop();
  ra.kichThuoc = Buffer.byteLength(JSON.stringify(ra));
  return ra;
}
module.exports = { timTriThuc, TRAN };
