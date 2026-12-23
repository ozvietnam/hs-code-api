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
const { RE_CUM_TUY_CHON } = require('./cum-tuy-chon');

const PHU_DINH = new Set(['không', 'chưa', 'chẳng', 'ko']);
const CHU_KHUNG = new Set(['không', 'chưa', 'đã', 'có', 'được', 'là', 'loại', 'các', 'sản', 'phẩm', 'khác']);
const TRAN_CHU = 6000;

const nhanCua = (nut) => String(chu(nut) || '').normalize('NFC').replace(/^[\s-]+/u, '').replace(/\((?:SEN|\*)\)/gu, '').replace(/[\s:]+$/u, '');
const la = (nut) => { const con = conTrucTiepBieu(nut); return con.length ? con.flatMap(la) : [nut.replace('bieu:', '')]; };
/** Từng vế của tên dòng: chữ có nghĩa, và vế đó nói "không, chưa" hay không. */
const veCua = (nhan) => nhan.toLowerCase().split(/[,;]/u).map((v) => v.match(/\p{L}+/gu) || []).map((v) => ({ loi: v.filter((w) => !CHU_KHUNG.has(w)), phu: v.some((w) => PHU_DINH.has(w)) })).filter((v) => v.loi.length);
/** Hai tên dòng giống hệt nhau trừ ĐÚNG MỘT vế đảo chiều; trả vế đó. "Có vòng, chưa hoàn thiện" với "không có vòng, đã hoàn thiện" đảo hai vế nên không tính. */
function veDao(nhanA, nhanB) {
  const [a, b] = [veCua(nhanA), veCua(nhanB)];
  if (!a.length || a.length !== b.length || a.some((v, i) => v.loi.join(' ') !== b[i].loi.join(' '))) return null;
  const dao = a.filter((v, i) => v.phu !== b[i].phu);
  return dao.length === 1 ? dao[0] : null;
}

const capTheoNhom = new Map();
/** Mã 8 số → các cặp dòng ngược nhau trên đường đi của nó: { loi, phuDinh, nut, nutKia, cuaMayChu }. `cuaMayChu`: cặp nằm dưới dòng "Bộ phận", "Của súng phun …", nên nói về máy chủ. */
function capNguoc(h4) {
  if (capTheoNhom.has(h4)) return capTheoNhom.get(h4);
  const theoMa = new Map();
  const ghi = (nut, nutKia, ve, cuaMayChu) => { for (const ma of la(nut)) theoMa.set(ma, [...(theoMa.get(ma) || []), { loi: ve.loi, phuDinh: ve.phu, nut, nutKia, cuaMayChu }]); };
  const di = (nut, cuaMayChu) => {
    const con = conTrucTiepBieu(nut);
    con.forEach((a, i) => con.slice(i + 1).forEach((b) => { const v = veDao(nhanCua(a), nhanCua(b)); if (v) { ghi(a, b, v, cuaMayChu); ghi(b, a, { loi: v.loi, phu: !v.phu }, cuaMayChu); } }));
    con.forEach((c) => di(c, cuaMayChu || /^(?:các )?(?:bộ phận|phụ kiện|của|dùng cho)(?!\p{L})/iu.test(nhanCua(c))));
  };
  di(`bieu:${h4}`, false);
  capTheoNhom.set(h4, theoMa);
  return theoMa;
}

/** Tên các dòng từ `nut` (không gồm nó) xuống tới mã. */
function duongDuoi(nut, ma) {
  for (const c of conTrucTiepBieu(nut)) {
    if (c === `bieu:${ma}`) return [nhanCua(c).toLowerCase()];
    const d = duongDuoi(c, ma);
    if (d) return [nhanCua(c).toLowerCase(), ...d];
  }
  return null;
}

// Khách ít khi viết đúng chữ "hoạt động bằng điện"; đây là cách nói thường ngày của đúng điều đó.
const CHOI = '(?<![\\p{L}_])(?:không|ko|k|chưa) (?:(?:cần|có|dùng|sử dụng|chạy|hoạt động|cắm|gắn|lắp|bằng|được) ){0,3}';
const RE_KHONG_DIEN = new RegExp(`${CHOI}(?:nguồn )?(?:điện|pin)(?!\\p{L})|(?<!\\p{L})(?:quay tay|vận hành bằng tay|bằng sức người)(?!\\p{L})`, 'giu');
// "Không có motor" không nói máy có dùng điện hay không (nồi điện cũng không có motor), nên bỏ khỏi chữ đem xét.
const RE_KHONG_MOTOR = new RegExp(`${CHOI}(?:mô ?tơ|motor|động cơ(?: điện)?)(?!\\p{L})`, 'giu');
const RE_CHAY_DIEN = /(?<!\p{L})(?:(?:chạy|dùng|sử dụng|hoạt động|vận hành|cấp|cắm) (?:bằng )?(?:nguồn )?(?:điện|pin)|động cơ điện|mô ?tơ|motor)(?!\p{L})|\d\s?(?:vac|vdc|v)(?!\p{L})/iu;
const RE_CO_DIEN = /(?<!\p{L})(?:điện|pin|ắc quy)(?!\p{L})/iu;

// "Hoạt động bằng điện" nói về chính món hàng. "Dùng cho máy hoạt động bằng điện" nói về máy chủ, nên không suy từ chữ "không dùng điện" của phụ tùng.
const laChuyenDien = (loi) => /(?:^| )hoạt động bằng điện$/u.test(loi.join(' ')) && !['của', 'cho', 'dùng'].includes(loi[0]);
const CHUA_XAY_RA = new Set(['để', 'trước', 'sẽ', 'chờ', 'cần', 'khi', 'cho', 'trừ', 'hoặc', 'hay', 'chống']); // "để nung kết", "trước khi tráng men"
const CHUA_CHAC = new Set(['chắc', 'hẳn', 'vì', 'thể', 'nghi', 'như', 'giống']);
const CHU_DEM = new Set(['được', 'qua', 'bị', 'có', 'phải', 'loại', 'dạng', 'là', 'hề']);

/** Khách khẳng định (true), phủ định (false), hay không nói rõ (null) điều này. */
function lapTruong(loi, chuKhach, cuaMayChu = false) {
  if (!cuaMayChu && laChuyenDien(loi)) {
    const xet = chuKhach.replace(RE_KHONG_MOTOR, ' '); const con = xet.replace(RE_KHONG_DIEN, ' ');
    if (con !== xet) return RE_CHAY_DIEN.test(con) || RE_CO_DIEN.test(con) ? null : false;
    return RE_CHAY_DIEN.test(con) ? true : null;
  }
  let khang = false; let phu = false; let moHo = false;
  for (const v of chuKhach.split(/[,;:!?()“”"\n]|\.(?!\d)|\s(?:nhưng|và)\s/u).map((x) => x.match(/[\p{L}_]+|\d+/gu) || [])) {
    v.forEach((w, dau) => {
      if (w !== loi[0]) return;
      let i = dau;
      for (const c of loi.slice(1)) { const j = v.slice(i + 1, i + 3).indexOf(c); if (j < 0) return; i += j + 1; }
      // Chỉ chữ đứng LIỀN cụm (qua chữ đệm "được", "qua", "có") mới nói về cụm đó: "không đường chứa ca cao" vẫn chứa ca cao, "chưa tuyển đã nung kết" là đã nung.
      let k = dau - 1; while (k >= 0 && CHU_DEM.has(v[k])) k -= 1;
      const da = v[k] === 'đã'; if (da) { k -= 1; while (k >= 0 && CHU_DEM.has(v[k])) k -= 1; }
      const sau = v.slice(i + 1);
      if (sau[0] === 'hay' || sau[0] === 'hoặc' || PHU_DINH.has(sau.at(-1)) || (da && CHUA_CHAC.has(v[k]))) moHo = true; // "nung kết chưa", "đã nung kết ở lò chưa?", "tráng men hay không", "chưa chắc đã nung kết"
      else if (PHU_DINH.has(v[k]) || v.slice(dau, i).some((x) => PHU_DINH.has(x))) phu = true;
      else if (loi.length === 1 && ((!da && v[dau - 1] !== 'có') || /^\d/.test(sau[0] || ''))) return; // một chữ ("no", "ren", "nhân") phải có "đã", "có" đứng ngay trước
      else if (!da && CHUA_XAY_RA.has(v[k])) moHo = true;
      else if (v.slice(0, dau).some((x) => PHU_DINH.has(x)) && !(da && v.slice(0, dau).join(' ').search(/(?:không|chưa|chẳng) phải/u) < 0)) moHo = true; // "không có lớp tráng men", "không phải hàng mẫu đã nung kết"
      else khang = true;
    });
  }
  return moHo || phu === khang ? null : khang;
}

/** Câu này hỏi đúng điều khách đã nói (điều làm hai dòng ngược nhau) hay không. */
const cungChuyen = (loi, cau) => {
  const chuCau = String(cau || '').normalize('NFC').toLowerCase();
  return laChuyenDien(loi) ? /(?<!\p{L})(?:(?:dùng|chạy|bằng|cần|cắm|sử dụng) (?:nguồn )?(?:điện|pin)|nguồn (?:cấp |cung cấp )?(?:điện|năng lượng)|quay tay|motor|mô ?tơ|động cơ điện)(?!\p{L})/u.test(chuCau) : loi.every((w) => chuCau.includes(w));
};

const docLoi = (loiKhach) => String(loiKhach || '').slice(0, TRAN_CHU).normalize('NFC').toLowerCase().replace(/(?<=^|[,;.:\n?])[^,;.:\n?]*\?/gu, ' ,') // vế hỏi thì không phải lời khẳng định
  // "thép không gỉ", "vải không dệt", "bơm chân không" không phải phủ định; "có hoặc không …", "đã hoặc chưa …" không nói gì.
  .replace(/\s+/gu, (k) => (k.includes('\n') ? '\n' : ' ')).replace(/(?<=^|[,;:.\n]) ?([^,;:.\n]{2,60}): ?(?:(không|chưa|ko|no)|có|yes)(?= ?(?:[,;.\n]|$))/gu, (_, ten, khong) => (khong ? ` không ${ten}` : ` ${ten}`)) // "Tráng men: không"
  .replace(/không (?=(?:gỉ|rỉ|dệt|khí|gian|dây)(?!\p{L}))/gu, 'không_').replace(/(?<!\p{L})chân không(?!\p{L})/gu, 'chân_không')
  .split(/(?<=[,;.\n])/u).map((v) => v.split(RE_CUM_TUY_CHON)).map(([dau, ...sau]) => (sau.length ? `${dau}, ` : dau)).join(' ');

const timCap = (ma, chuKhach) => (capNguoc(ma.slice(0, 4)).get(ma) || []).find((c) => lapTruong(c.loi, chuKhach, c.cuaMayChu) === c.phuDinh) || null;

/**
 * @param {string} hs mã 8 số máy sắp trả
 * @param {string} loiKhach lời khách tả hàng
 * @returns {null | { nhan: string, nhanNguoc: string, loi: string[], sang: string|null, reasonVi: string }}
 *   `sang`: mã đối ứng ở phía khách nói. Chỉ có khi mọi dòng trung gian cũng giống hệt (hoặc phía đó chỉ có một mã) và mã đó không trái điều nào khác.
 */
function dongNguocLoiKhach(hs, loiKhach) {
  const ma = String(hs || '').replace(/\D/g, '');
  if (ma.length !== 8) return null;
  const chuKhach = docLoi(loiKhach);
  const trai = timCap(ma, chuKhach);
  if (!trai) return null;
  const maKia = la(trai.nutKia);
  const duongMa = (duongDuoi(trai.nut, ma) || []).join(' › ');
  const giong = maKia.filter((m) => (duongDuoi(trai.nutKia, m) || []).join(' › ') === duongMa);
  const chon = maKia.length === 1 ? maKia[0] : (giong.length === 1 ? giong[0] : null);
  const sang = chon && !timCap(chon, chuKhach) ? chon : null;
  const [nhan, nhanNguoc] = [nhanCua(trai.nut), nhanCua(trai.nutKia)];
  return { nhan, nhanNguoc, loi: trai.loi, sang, reasonVi: `Khách nói rõ hàng thuộc loại "${nhanNguoc}", nên không vào dòng "${nhan}" của mã ${ma}.${sang ? ` Dòng đối ứng: ${sang}.` : ''}` };
}

module.exports = { dongNguocLoiKhach, cungChuyen };
