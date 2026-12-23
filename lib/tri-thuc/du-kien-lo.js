'use strict';
/**
 * lib/tri-thuc/du-kien-lo.js — dữ kiện quyết mã mà khách CHƯA nói (#3228).
 *
 * Mục từ điển đúc từ một lô hàng thật mang theo dữ kiện của lô đó ("chất liệu: nhựa PU") và giả định của các mô hình đã giải mã
 * ("cả mũ dép và đế ngoài đều bằng plastic"). Mã chỉ đúng với dữ kiện ấy, mà tên hàng thường không nói ra: "Dép guốc" ra 64029990 vì
 * lô gốc bằng nhựa. Hàm ở đây tách hai loại:
 *   - dữ kiện QUYẾT MÃ (chất liệu, con số, công dụng mà các dòng cùng nhóm có phân biệt; hàng là bộ phận của máy nào) → phải hỏi khách;
 *   - giả định thông thường ("không có mũi bảo vệ", "không chứa dược chất") → chỉ nói rõ với khách (quyết định 24/11).
 * Tất định, chỉ đọc chữ biểu thuế; không đoán nghĩa hàng, không chốt mã.
 */
const { chu } = require('./ghim-toa-do');
const { conTrucTiepBieu } = require('./bac-bieu');

const NAM_CHU = '(?<![\\p{L}])'; const HET_CHU = '(?![\\p{L}])';
const tuBien = (ds) => new RegExp(`${NAM_CHU}(?:${ds})${HET_CHU}`, 'giu');
// Mỗi hàng một lớp vật liệu: khách nói một chữ trong lớp là đã nói lớp đó (dùng cho giả định viết thành câu).
const LOP_VAT_LIEU = [
  'nhựa|plastic|pvc|pu|pp|pe|pet|abs|hdpe|ldpe|acrylic|mica|nylon|polyme|composite|tpu|eva|silicone?',
  'cao su|latex', 'gỗ|mdf|ván ép|gỗ dán', 'da thuộc|da tổng hợp|da bò|da thật|da cừu|da lợn', 'thép|inox|sắt|gang|tôn', 'nhôm', 'đồng|đồng thau|đồng đỏ', 'kẽm',
  'kim loại|hợp kim', 'thủy tinh|thuỷ tinh|kính', 'gốm|sứ|sành', 'vải|sợi|dệt|len|bông|cotton|polyester|lụa|tơ tằm|nỉ', 'giấy|bìa|các tông', 'đá|bê tông|xi măng', 'tre|mây|nứa', 'gốm kim loại|cacbua|carbua|hợp kim cứng|kim cương',
].map(tuBien);
const RE_VAT_LIEU = new RegExp(`${NAM_CHU}(?:kim loại|plastic|nhựa|cao su|gỗ|da thuộc|da tổng hợp|thép|sắt|gang|nhôm|đồng|kẽm|chì|thủy tinh|thuỷ tinh|gốm|sứ|vải|dệt|sợi|xơ|len|bông|tơ tằm|giấy|bìa|đá|xi măng|vật liệu|hợp kim|cacbua|tre|mây)${HET_CHU}`, 'iu');
const RE_CONG_DUNG = new RegExp(`${NAM_CHU}(?:dùng|sử dụng|để|phù hợp|thiết kế)${HET_CHU}`, 'iu');
const RE_SO_DON_VI = /\d+(?:[.,]\d+)*\s*(?:phần trăm|\u0025|mm|cm|dm|m2|m3|m|kg|g|tấn|lít|l|ml|cc|cm3|kw|kva|w|v|a|hz|bar|°c|hp|dtex|denier|sợi)(?![\p{L}])/giu;
const RE_PHAN_LO = /^(chất liệu|công dụng|thông số)\s*:\s*(\S.*)$/iu;
// Giả định "hàng như thường thấy": nói rõ với khách là đủ, không hỏi.
const RE_THONG_THUONG = /thông thường|thông dụng|phổ biến|hoàn chỉnh|nguyên chiếc|chú giải|đáp ứng|thỏa mãn|thoả mãn/iu;
const TU_NOI = new Set(['và', 'hoặc', 'bằng', 'của', 'các', 'trong', 'để', 'với', 'có', 'cho', 'dùng', 'là', 'làm', 'được', 'loại', 'phần', 'trăm', 'như', 'từ', 'một', 'hàng', 'sản', 'phẩm']);
const tachTu = (s) => (String(s || '').normalize('NFC').toLowerCase().match(/\p{L}{2,}/gu) || []).filter((t) => !TU_NOI.has(t));
const tiLeDaNoi = (tu, khach) => (tu.length ? tu.filter((t) => khach.has(t)).length / tu.length : 1);
const CUNG_DON_VI = { cm3: 'cc', l: 'lít', ml: 'lít', w: 'kw', hp: 'kw', kva: 'kw', mm: 'm', cm: 'm', dm: 'm', g: 'kg', 'tấn': 'kg', '\u0025': 'phần trăm' };
/** Các đại lượng (theo đơn vị) có kèm con số trong câu: khách đã nói "100cc" thì dung tích là điều đã biết. */
const daiLuong = (s) => (String(s).toLowerCase().match(RE_SO_DON_VI) || []).map((x) => x.replace(/^[\d.,\s]+/, '')).map((d) => CUNG_DON_VI[d] || d);

const gotNhan = (x) => String(x).normalize('NFC').replace(/^[\s-]+/u, '').replace(/[\s:]+$/u, '').toLowerCase();
const nhanNhom = new Map();
/** Chữ của mọi dòng cùng nhóm 4 số: loại dữ kiện nào quyết mã thì hiện ở đây. */
function chuCungNhom(ma) {
  const n4 = String(ma || '').replace(/\D/g, '').slice(0, 4);
  if (!nhanNhom.has(n4)) {
    const ds = new Set(); const cho = [`bieu:${n4}`];
    while (cho.length) { const nut = cho.pop(); ds.add(chu(nut)); cho.push(...conTrucTiepBieu(nut)); }
    const s = [...ds].filter(Boolean).join(' ; ').normalize('NFC');
    nhanNhom.set(n4, { nhan: new Set([...ds].filter(Boolean).map(gotNhan)), vatLieu: RE_VAT_LIEU.test(s), congDung: RE_CONG_DUNG.test(s), so: daiLuong(s).length > 0 });
  }
  return nhanNhom.get(n4);
}

/** Phần khẳng định của một giả định: bỏ ngoặc và mọi thứ từ chữ phủ định đầu tiên. */
const phanKhangDinh = (g) => String(g).normalize('NFC').replace(/\([^)]*\)/g, ' ').split(/(?<![\p{L}])(?:không|trừ|chưa|ngoại trừ|chứ)(?![\p{L}])|;/iu)[0].trim();

/**
 * @param {string} cauKhach mọi điều khách đã nói (tên, mô tả, chất liệu, công dụng)
 * @param {{ma: string, giaDinh?: string[]}} ketLuan
 * @returns {string[]} dữ kiện quyết mã khách chưa nói, mỗi loại một câu; rỗng = tên và lời khách đã đủ
 */
function duKienChuaNoi(cauKhach, ketLuan) {
  const giaDinh = (ketLuan && ketLuan.giaDinh) || [];
  if (!giaDinh.length) return [];
  const q = String(cauKhach || '').normalize('NFC').toLowerCase();
  const khach = new Set(tachTu(q));
  const quyet = chuCungNhom(ketLuan.ma);
  const soKhach = new Set(daiLuong(q));
  const thieu = {};
  const ghi = (loai, cau) => { if (!thieu[loai]) thieu[loai] = cau; };
  const ve = giaDinh.flatMap((g) => String(g).normalize('NFC').split(/\s+;\s+/)).map((x) => x.trim()).filter(Boolean);
  // Dữ kiện của lô ghi ngắn gọn hơn, nên xét trước; cùng loại thì không hỏi lại bằng câu dài.
  for (const v of ve) {
    const m = RE_PHAN_LO.exec(v);
    if (!m) continue;
    const loai = m[1].toLowerCase();
    if (loai === 'chất liệu' && quyet.vatLieu) {
      const phan = m[2].split(/[,;+/]|\s(?:và|kết hợp)\s/u).map(tachTu).filter((x) => x.length);
      if (phan.some((x) => tiLeDaNoi(x, khach) <= 0.5)) ghi('vatLieu', v);
    } else if (loai === 'công dụng' && quyet.congDung && tiLeDaNoi(tachTu(m[2]), khach) === 0) ghi('congDung', v);
    else if (loai === 'thông số' && quyet.so && daiLuong(m[2]).some((s) => !soKhach.has(s))) ghi('so', v);
  }
  for (const v of ve) {
    if (RE_PHAN_LO.test(v)) continue;
    const p = phanKhangDinh(v);
    if (!p) continue;
    if (quyet.vatLieu && LOP_VAT_LIEU.some((re) => p.search(re) >= 0 && q.search(re) < 0)) ghi('vatLieu', p);
    if (quyet.so && daiLuong(p).some((s) => !soKhach.has(s))) ghi('so', p);
    const chuMay = /(?<![\p{L}])bộ phận(?:\s+\p{L}+){0,3}?\s+(?:của|cho|trong)\s+(.+)$/iu.exec(p);
    if (chuMay && tiLeDaNoi(tachTu(chuMay[1]), khach) === 0) { ghi('mayChu', p); continue; }
    // Câu của mô hình (không phải tên dòng biểu) gần như không dính tới lời khách: nó tả một món cụ thể hơn món khách nói
    // ("Trục cơ" ↔ "trục truyền động trạm bơm nhũ tương").
    const chuP = tachTu(p);
    if (chuP.length >= 3 && !daiLuong(p).length && !RE_THONG_THUONG.test(v) && !quyet.nhan.has(gotNhan(v)) && tiLeDaNoi(chuP, khach) <= 0.25) ghi('moTa', p);
  }
  return [...new Set(Object.values(thieu))];
}

module.exports = { duKienChuaNoi };
