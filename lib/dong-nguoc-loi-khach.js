'use strict';
/**
 * lib/dong-nguoc-loi-khach.js — mã 8 số nằm dưới một dòng biểu thuế nói NGƯỢC điều khách nói rõ (#3228).
 *
 * Đo máy thật 23/12/2026: khách ghi "quặng sắt chưa qua nung kết", máy trả 2601.12.90 (dưới dòng "Đã nung kết"). `checkPolarity` chỉ đọc tên
 * dòng cuối ("Loại khác") nên không thấy. Ở đây đọc cả đường đi, và chỉ xét những cặp dòng CÙNG CẤP nói ngược nhau đúng một điều:
 * "Đã nung kết" ↔ "Chưa nung kết", "Hoạt động bằng điện" ↔ "Không hoạt động bằng điện". Cặp lấy từ chính biểu thuế, không có bảng viết tay.
 * Đổi mã là việc nặng, nên chỉ làm khi khách PHỦ ĐỊNH rõ điều của dòng ("chưa nung kết", "không dùng điện"). Khách khẳng định ("đã nung kết",
 * "chạy điện 220 V") thì chỉ báo người xem. Khách không nói, nói cả hai chiều, hỏi, hay còn nghi ngờ thì im lặng.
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
/** Mã 8 số → các cặp dòng ngược nhau trên đường đi của nó: { loi, phuDinh, nut, nutKia }. Dưới dòng "Bộ phận", "Của súng phun …" thì chuyện dùng điện là của máy chủ, lời tả phụ tùng không nói tới, nên không ghép cặp. */
function capNguoc(h4) {
  if (capTheoNhom.has(h4)) return capTheoNhom.get(h4);
  const theoMa = new Map();
  const ghi = (nut, nutKia, ve) => { for (const ma of la(nut)) theoMa.set(ma, [...(theoMa.get(ma) || []), { loi: ve.loi, phuDinh: ve.phu, nut, nutKia }]); };
  const di = (nut, cuaMayChu) => {
    const con = conTrucTiepBieu(nut);
    con.forEach((a, i) => con.slice(i + 1).forEach((b) => { const v = veDao(nhanCua(a), nhanCua(b)); if (v && !(cuaMayChu && v.loi.includes('điện'))) { ghi(a, b, v); ghi(b, a, { loi: v.loi, phu: !v.phu }); } }));
    con.forEach((c) => di(c, cuaMayChu || /^(?:các )?(?:(?:bộ phận|phụ kiện)(?=$|[,;(]|\s+(?:và|của|dùng|cho)(?!\p{L}))|(?:của|dùng cho)(?!\p{L}))/iu.test(nhanCua(c))));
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
const CHU_DEM = new Set(['được', 'qua', 'bị', 'có', 'phải', 'loại', 'dạng', 'là', 'hề', 'từng']);
// Trong vế có những chữ này thì lời khách còn ngờ, còn điều kiện, hoặc nói việc chưa làm: "chưa chắc đã nung kết", "nếu chưa nung kết", "để nung kết".
const CON_NGO = new Set(['chắc', 'chắn', 'hẳn', 'thể', 'nghi', 'ngờ', 'như', 'vẻ', 'lẽ', 'nếu', 'khi', 'rõ', 'biết', 'vì', 'hoặc', 'hay', 'để', 'trước', 'sẽ', 'chờ', 'cần', 'trừ']);
/** Các vị trí cụm `loi` nằm trong vế `v` (cho xen một chữ): [đầu, cuối]. */
const timCum = (v, loi) => v.flatMap((w, dau) => {
  if (w !== loi[0]) return [];
  let i = dau;
  for (const c of loi.slice(1)) { const j = v.slice(i + 1, i + 3).indexOf(c); if (j < 0) return []; i += j + 1; }
  return [[dau, i]];
});
const tachVe = (chu) => chu.split(/[,;:!()“”"\n/]|\.(?!\d)|\s[-–]\s|\s(?:nhưng|và)\s/u).map((x) => x.match(/[\p{L}_]+|\d+/gu) || []);

/** Khách nói rõ là có (true), nói rõ là không (false), hay chưa nói rõ (null). Cụm đứng trơ, không kèm "đã, có, chưa, không" ngay trước, là chưa nói rõ. */
function lapTruong(loi, chuKhach) {
  if (laChuyenDien(loi)) {
    const xet = chuKhach.replace(RE_KHONG_MOTOR, ' '); const con = xet.replace(RE_KHONG_DIEN, ' ');
    const ngo = tachVe(chuKhach).some((v) => v.some((w) => CON_NGO.has(w)) && /điện|pin/u.test(v.join(' ')));
    if (con !== xet) return ngo || RE_CHAY_DIEN.test(con) || RE_CO_DIEN.test(con) ? null : false;
    return !ngo && RE_CHAY_DIEN.test(con) ? true : null;
  }
  let khang = false; let phu = false;
  for (const v of tachVe(chuKhach)) for (const [dau, cuoi] of timCum(v, loi)) {
    const sau = v.slice(cuoi + 1);
    if (sau[0] === 'hay' || sau[0] === 'hoặc' || PHU_DINH.has(sau.at(-1)) || (loi.length === 1 && /^\d/.test(sau[0] || ''))) return null; // "nung kết hay không", "nung kết chưa", "no 123"
    let k = dau - 1; while (k >= 0 && CHU_DEM.has(v[k])) k -= 1;
    const coDung = v.slice(k + 1, dau).includes('có'); const da = v[k] === 'đã';
    if (da) { k -= 1; while (k >= 0 && CHU_DEM.has(v[k])) k -= 1; }
    const truoc = v.slice(0, Math.max(0, k));
    if (PHU_DINH.has(v[k]) || v.slice(dau, cuoi).some((x) => PHU_DINH.has(x))) {
      if (truoc.some((x) => CON_NGO.has(x)) || CON_NGO.has(v[k]) || (truoc.at(-1) === 'phải' && PHU_DINH.has(truoc.at(-2)))) return null; // "không phải chưa nung kết"
      phu = true;
    } else if (v.slice(0, dau).some((x) => PHU_DINH.has(x) || CON_NGO.has(x))) return null; // chữ phủ định của điều khác, hoặc còn ngờ
    else if (da || coDung) khang = true;
  }
  return phu === khang ? null : khang;
}

/** Câu này hỏi đúng điều làm hai dòng ngược nhau hay không. */
const cungChuyen = (loi, cau) => {
  const chuCau = String(cau || '').normalize('NFC').toLowerCase();
  if (laChuyenDien(loi)) return /(?<!\p{L})(?:(?:dùng|chạy|bằng|cần|cắm|sử dụng) (?:nguồn )?(?:điện|pin)|nguồn (?:cấp |cung cấp )?(?:điện|năng lượng)|quay tay|motor|mô ?tơ|động cơ điện)(?!\p{L})/u.test(chuCau);
  return tachVe(chuCau.replace(/\?/gu, ' ')).some((v) => timCum(v, loi).some(([dau]) => loi.length > 1 || ['có', 'đã', 'được', 'chưa', 'không'].includes(v[dau - 1])));
};

/** Bỏ vế hỏi ("có phải kiểm dịch không?"); câu hỏi đuôi ("…, đúng không?") thì bỏ cả vế đứng trước nó. */
function boVeHoi(chu) {
  const manh = chu.split(/([,;.:\n?()/]|\s[-–]\s)/u); const giu = [];
  for (let i = 0; i < manh.length; i += 2) {
    if (manh[i + 1] === '?') { if (/^\s*(?:(?:có )?(?:đúng|phải)(?: vậy)? (?:không|ko|chưa)|à|hả|nhỉ|chứ)\s*$/u.test(manh[i])) giu.pop(); giu.push(' , '); } else giu.push(manh[i] + (manh[i + 1] || ''));
  }
  return giu.join('');
}

const docLoi = (loiKhach) => boVeHoi(String(loiKhach || '').slice(0, TRAN_CHU).normalize('NFC').toLowerCase())
  // "thép không gỉ", "vải không dệt", "bơm chân không" không phải phủ định; "có hoặc không …", "đã hoặc chưa …" không nói gì.
  .replace(/[^\S\n]+/gu, ' ').replace(/(?<=^|[,;:.\n]) ?([^,;:.\n]{2,60}): ?(?:(không|chưa|ko|no|false)|có|yes|true|rồi)(?= ?(?:[,;.\n]|$))/gu, (_, ten, khong) => (khong ? ` không ${ten}` : ` có ${ten}`)) // "Tráng men: không"
  .replace(/không (?=(?:gỉ|rỉ|dệt|khí|gian|dây)(?!\p{L}))/gu, 'không_').replace(/(?<!\p{L})chân không(?!\p{L})/gu, 'chân_không')
  .split(/(?<=[,;.\n])/u).map((v) => v.split(RE_CUM_TUY_CHON)).map(([dau, ...sau]) => (sau.length ? `${dau}, ` : dau)).join(' ');

const timCap = (ma, chuKhach) => (capNguoc(ma.slice(0, 4)).get(ma) || []).find((c) => lapTruong(c.loi, chuKhach) === c.phuDinh) || null;

/**
 * @param {string} hs mã 8 số máy sắp trả
 * @param {string} loiKhach lời khách tả hàng
 * @returns {null | { nhan: string, nhanNguoc: string, loi: string[], sang: string|null, reasonVi: string }}
 *   `sang`: mã đối ứng ở phía khách nói. Chỉ có khi khách phủ định rõ, mọi dòng trung gian cũng giống hệt (hoặc phía đó chỉ có một mã) và mã đó không trái điều nào khác.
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
  const chon = trai.phuDinh ? null : maKia.length === 1 ? maKia[0] : (giong.length === 1 ? giong[0] : null);
  const sang = chon && !timCap(chon, chuKhach) ? chon : null;
  const [nhan, nhanNguoc] = [nhanCua(trai.nut), nhanCua(trai.nutKia)];
  return { nhan, nhanNguoc, loi: trai.loi, sang, reasonVi: `Khách nói rõ hàng thuộc loại "${nhanNguoc}", nên không vào dòng "${nhan}" của mã ${ma}.${sang ? ` Dòng đối ứng: ${sang}.` : ''}` };
}

const TRUONG_TEN = ['labelVi', 'ten', 'name', 'label', 'nhan', 'title', 'thuocTinh', 'attribute', 'key', 'khoa'];
const TRUONG_GIA_TRI = ['valueVi', 'giaTri', 'value', 'val', 'traLoi', 'answer', 'noiDung'];
const chuGiaTri = (v) => (v === true ? 'có' : v === false ? 'không' : v === null || v === undefined ? '' : [v].flat().filter((y) => typeof y !== 'object').join(', '));
/** Thông số gửi dạng chữ, mảng, { ten, giaTri } hay { "Tráng men": false } đều đọc thành "tên: giá trị"; giá trị không được rơi mất, vì mất chữ "không" là hiểu ngược. */
function chuThongSo(x) {
  if (typeof x === 'string' || typeof x === 'number') return [String(x)];
  if (Array.isArray(x)) return x.flatMap(chuThongSo);
  if (!x || typeof x !== 'object') return [];
  const ten = TRUONG_TEN.find((k) => typeof x[k] === 'string' && x[k].trim()); const gia = TRUONG_GIA_TRI.find((k) => k in x);
  if (ten && gia) return [`${x[ten]}: ${chuGiaTri(x[gia])}`];
  return Object.entries(x).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? chuThongSo(v) : [`${k}: ${chuGiaTri(v)}`]));
}
/** Mọi lời khách tả hàng trong hồ sơ, mỗi điều một dòng. Không lấy nhãn hiệu, model ("No 123" không phải lời tả). */
const loiKhachTrongHoSo = (raw = {}, chuAnh = '') => [raw.tenHang, raw.name, raw.productName, raw.customerDescription, raw.moTa, raw.specs, raw.technicalSpec, raw.thongSoKhach, raw.chatLieu, raw.material, raw.congDung, raw.purpose, raw.chucNang, raw.facts, chuAnh]
  .flatMap(chuThongSo).filter((x) => x.trim()).join('\n');

module.exports = { dongNguocLoiKhach, cungChuyen, loiKhachTrongHoSo };
