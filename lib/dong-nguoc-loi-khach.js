'use strict';
/**
 * lib/dong-nguoc-loi-khach.js — mã 8 số nằm dưới một dòng biểu thuế nói NGƯỢC điều khách nói rõ (#3228).
 *
 * Đo máy thật 23/12/2026: khách ghi "quặng sắt chưa qua nung kết", máy trả 2601.12.90 (dưới dòng "Đã nung kết"). `checkPolarity` chỉ đọc tên
 * dòng cuối ("Loại khác") nên không thấy. Ở đây đọc cả đường đi, và chỉ xét những cặp dòng CÙNG CẤP nói ngược nhau đúng một điều:
 * "Đã nung kết" ↔ "Chưa nung kết", "Hoạt động bằng điện" ↔ "Không hoạt động bằng điện". Cặp lấy từ chính biểu thuế, không có bảng viết tay.
 * Khách không nói, hoặc nói cả hai chiều, thì im lặng.
 */
const { conTrucTiepBieu } = require('./tri-thuc/bac-bieu');
const { chu } = require('./tri-thuc/ghim-toa-do');

const PHU_DINH = new Set(['không', 'chưa', 'chẳng', 'ko']);
const KHANG_DINH = new Set(['đã', 'được', 'có']);
const CHU_KHUNG = new Set(['không', 'chưa', 'đã', 'có', 'được', 'là', 'loại', 'các', 'sản', 'phẩm', 'khác']);
const TRAN_CHU = 6000;

const nhanCua = (nut) => String(chu(nut) || '').normalize('NFC').replace(/^[\s-]+/u, '').replace(/\((?:SEN|\*)\)/gu, '').replace(/[\s:]+$/u, '');
const coPhuDinh = (nhan) => (nhan.toLowerCase().match(/\p{L}+/gu) || []).some((w) => PHU_DINH.has(w));
const loiCua = (nhan) => (nhan.toLowerCase().match(/\p{L}+/gu) || []).filter((w) => !CHU_KHUNG.has(w));
const la = (nut) => { const con = conTrucTiepBieu(nut); return con.length ? con.flatMap(la) : [nut.replace('bieu:', '')]; };

const capTheoNhom = new Map();
/** Mã 8 số → các cặp dòng ngược nhau trên đường đi của nó: { loi, phuDinh, nhan, nhanNguoc, maKia }. */
function capNguoc(h4) {
  if (capTheoNhom.has(h4)) return capTheoNhom.get(h4);
  const theoMa = new Map();
  const ghi = (nut, kia, loi) => { for (const ma of la(nut)) theoMa.set(ma, [...(theoMa.get(ma) || []), { loi, phuDinh: coPhuDinh(nhanCua(nut)), nhan: nhanCua(nut), nhanNguoc: nhanCua(kia), maKia: la(kia) }]); };
  const di = (nut) => {
    const con = conTrucTiepBieu(nut);
    con.forEach((a, i) => con.slice(i + 1).forEach((b) => {
      const [na, nb] = [nhanCua(a), nhanCua(b)]; const loi = loiCua(na);
      if (loi.length && coPhuDinh(na) !== coPhuDinh(nb) && loi.join(' ') === loiCua(nb).join(' ')) { ghi(a, b, loi); ghi(b, a, loi); }
    }));
    con.forEach(di);
  };
  di(`bieu:${h4}`);
  capTheoNhom.set(h4, theoMa);
  return theoMa;
}

// Khách ít khi viết đúng chữ "hoạt động bằng điện"; đây là cách nói thường ngày của đúng điều đó.
const RE_CHAY_DIEN = /(?<!\p{L})(?:(?:chạy|dùng|sử dụng|hoạt động bằng|cấp|cắm) (?:nguồn )?(?:điện|pin)|động cơ điện|mô ?tơ|motor)(?!\p{L})|\d\s?(?:vac|vdc|v)(?!\p{L})/giu;
const RE_KHONG_DIEN = /(?<![\p{L}_])(?:không|ko|k) (?:cần )?(?:dùng|sử dụng|chạy|hoạt động bằng|cắm) (?:nguồn )?điện|(?<!\p{L})(?:quay tay|vận hành bằng tay|bằng sức người)(?!\p{L})/giu;

/** Khách khẳng định (true), phủ định (false), hay không nói rõ (null) điều này. */
function lapTruong(loi, chuKhach) {
  if (/^(?:của máy |dùng cho máy )?hoạt động bằng điện$/u.test(loi.join(' '))) {
    const phu = chuKhach.search(RE_KHONG_DIEN) >= 0; const khang = chuKhach.replace(RE_KHONG_DIEN, ' ').search(RE_CHAY_DIEN) >= 0;
    return phu === khang ? null : khang;
  }
  let khang = false; let phu = false;
  const ve = chuKhach.split(/[,;:!?()“”"\n]|\.(?!\d)|\s(?:nhưng|và)\s/u);
  for (const v of ve.map((x) => x.match(/[\p{L}_]+/gu) || [])) {
    v.forEach((w, dau) => {
      if (w !== loi[0]) return;
      let i = dau;
      for (const c of loi.slice(1)) { const j = v.slice(i + 1, i + 3).indexOf(c); if (j < 0) return; i += j + 1; }
      const truoc = v.slice(Math.max(0, dau - 3), dau);
      if ([...truoc, ...v.slice(dau, i)].some((x) => PHU_DINH.has(x))) phu = true; // "gang đúc chưa tráng men": chữ phủ định có thể nằm giữa cụm
      else if (loi.length > 1 || truoc.slice(-2).some((x) => KHANG_DINH.has(x))) khang = true; // một chữ ("ren", "no") dễ trùng nghĩa khác, phải có "đã", "có"
    });
  }
  return phu === khang ? null : khang;
}

/**
 * @param {string} hs mã 8 số máy sắp trả
 * @param {string} loiKhach lời khách tả hàng
 * @returns {null | { nhan: string, nhanNguoc: string, sang: string|null, reasonVi: string }} `sang`: dòng đối ứng ở phía khách nói, khi chỉ có một
 */
function dongNguocLoiKhach(hs, loiKhach) {
  const ma = String(hs || '').replace(/\D/g, '');
  if (ma.length !== 8) return null;
  const cap = capNguoc(ma.slice(0, 4)).get(ma);
  if (!cap) return null;
  // "thép không gỉ", "vải không dệt", "bơm chân không" không phải phủ định.
  const chuKhach = String(loiKhach || '').slice(0, TRAN_CHU).normalize('NFC').toLowerCase().replace(/không (?=(?:gỉ|dệt|khí|gian|dây)(?!\p{L}))/gu, 'không_').replace(/(?<!\p{L})chân không(?!\p{L})/gu, 'chân_không');
  const trai = cap.find((c) => lapTruong(c.loi, chuKhach) === c.phuDinh);
  if (!trai) return null;
  const nhanMa = nhanCua(`bieu:${ma}`).toLowerCase();
  const cungTen = trai.maKia.filter((m) => nhanCua(`bieu:${m}`).toLowerCase() === nhanMa);
  const sang = trai.maKia.length === 1 ? trai.maKia[0] : (cungTen.length === 1 ? cungTen[0] : null);
  return { nhan: trai.nhan, nhanNguoc: trai.nhanNguoc, sang, reasonVi: `Khách nói rõ hàng thuộc loại "${trai.nhanNguoc}", nên không vào dòng "${trai.nhan}" của mã ${ma}.${sang ? ` Dòng đối ứng: ${sang}.` : ''}` };
}

module.exports = { dongNguocLoiKhach };
