// lib/ban-chat/duyet-dieu-kien.js — đi qua mọi điều kiện có ô `fact` trong một sổ tay nhóm 4 số, kèm bậc 4 / 6 / 8.
// Thuần: nhận đối tượng sổ tay đã đọc, không đọc tệp.
'use strict';

const BAC_THEO_KHOA = { dieuKienVao: 4, tieuChi6: 6, dong8: 8 };
const RE_MA = /^\d{4,8}$/;

function bacTheoMa(ma) {
  const s = String(ma == null ? '' : ma).replace(/\D/g, '');
  if (!RE_MA.test(s)) return null;
  if (s.length <= 4) return 4;
  if (s.length <= 6) return 6;
  return 8;
}

/**
 * @param {object} soTay nội dung data/so-tay/<nhóm>.json
 * @param {(dk:object, nguCanh:{khoaGoc:string, bac:number|null, ma:string|null, nguon:string|null, trich:string|null, nguonLoai:string|null})=>void} goi
 */
function duyetDieuKien(soTay, goi) {
  const di = (o, nc) => {
    if (Array.isArray(o)) { for (const x of o) di(x, nc); return; }
    if (!o || typeof o !== 'object') return;
    let moi = nc;
    const ma = o.hs || o.hs6 || (typeof o.id === 'string' && RE_MA.test(o.id) ? o.id : null);
    if (ma || typeof o.nguon === 'string') {
      moi = { ...nc };
      if (ma) { moi.ma = String(ma); moi.bac = bacTheoMa(ma) || nc.bac; }
      // Điều kiện con thường không tự mang nguồn: thừa hưởng nguồn của dòng chứa nó.
      if (typeof o.nguon === 'string') { moi.nguon = o.nguon; moi.trich = typeof o.trich === 'string' ? o.trich : null; moi.nguonLoai = o.nguonLoai || null; }
    }
    if (typeof o.fact === 'string' && o.fact && Object.prototype.hasOwnProperty.call(o, 'op')) goi(o, moi);
    for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') di(v, moi);
  };
  for (const [khoa, v] of Object.entries(soTay || {})) {
    if (!v || typeof v !== 'object') continue;
    di(v, { khoaGoc: khoa, bac: BAC_THEO_KHOA[khoa] || null, ma: null, nguon: null, trich: null, nguonLoai: null });
  }
}

module.exports = { duyetDieuKien, bacTheoMa };
