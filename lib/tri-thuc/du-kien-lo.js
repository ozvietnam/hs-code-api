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
const { RE_CUM_TUY_CHON } = require('../cum-tuy-chon');

const NAM_CHU = '(?<![\\p{L}])'; const HET_CHU = '(?![\\p{L}])';
const tuBien = (ds) => new RegExp(`${NAM_CHU}(?:${ds})${HET_CHU}`, 'giu');
// Mỗi hàng một lớp vật liệu: khách nói một chữ trong lớp là đã nói lớp đó (dùng cho giả định viết thành câu).
const LOP_VAT_LIEU = [
  'nhựa|plastic|polyme|poly|poly(?!este)\\p{L}+|propylen|etylen|vinyl clorua|styren|polycarbonate?|bopp|pvc|pu|pp|pe|pc|ps|pet|abs|hdpe|ldpe|acrylic|mica|nylon|polyme|composite|tpu|eva|silicone?',
  'cao su|latex', 'gỗ|mdf|ván ép|gỗ dán', 'da thuộc|da tổng hợp|da bò|da thật|da cừu|da lợn', 'thép|inox|sắt|gang|tôn', 'nhôm', 'đồng|đồng thau|đồng đỏ', 'kẽm',
  'kim loại|hợp kim', 'thủy tinh|thuỷ tinh|kính', 'gốm|sứ|sành', 'vải|sợi|dệt|len|bông|cotton|polyester|lụa|tơ tằm|nỉ', 'giấy|bìa|các tông', 'đá|bê tông|xi măng', 'tre|mây|nứa', 'gốm kim loại|cacbua|carbua|hợp kim cứng|kim cương',
].map(tuBien);
const RE_VAT_LIEU = new RegExp(`${NAM_CHU}(?:kim loại|plastic|nhựa|cao su|gỗ|da thuộc|da tổng hợp|thép|sắt|gang|nhôm|đồng|kẽm|chì|thủy tinh|thuỷ tinh|gốm|sứ|vải|dệt|sợi|xơ|len|bông|tơ tằm|giấy|bìa|đá|xi măng|vật liệu|hợp kim|cacbua|tre|mây)${HET_CHU}`, 'iu');
const RE_CONG_DUNG = new RegExp(`${NAM_CHU}(?:dùng|sử dụng|để|phù hợp|thiết kế)${HET_CHU}`, 'iu');
const RE_SO_DON_VI = /\d+(?:[.,]\d+)*\s*(?:phần trăm|\u0025|mm|cm|dm|m2|m3|m|kg|g|tấn|lít|l|ml|cc|cm3|kw|kva|w|v|a|hz|bar|°c|hp|btu|dtex|denier|sợi)(?![\p{L}])/giu;
const RE_PHAN_LO = /^(chất liệu|công dụng|thông số)\s*:\s*(\S.*)$/iu;
// Giả định "hàng như thường thấy": nói rõ với khách là đủ, không hỏi.
const RE_THONG_THUONG = /thông thường|thông dụng|phổ biến|hoàn chỉnh|nguyên chiếc|chú giải|đáp ứng|thỏa mãn|thoả mãn/iu;
const TU_NOI = new Set(['và', 'hoặc', 'bằng', 'của', 'các', 'trong', 'để', 'với', 'có', 'cho', 'dùng', 'là', 'làm', 'được', 'loại', 'phần', 'trăm', 'như', 'từ', 'một', 'hàng', 'sản', 'phẩm']);
const tachTu = (s) => (String(s || '').normalize('NFC').toLowerCase().replace(/thép không gỉ/g, 'inox').replace(/máy xử lý dữ liệu tự động/g, 'máy tính').replace(/(?<![\p{L}])ô tô(?![\p{L}])/gu, 'xe ôtô').replace(/(?<![\p{L}])(?:xe )?mô ?tô(?![\p{L}])/gu, 'xe máy').replace(/(?<![\p{L}])(động cơ|sân bay)(?![\p{L}])/gu, (x) => x.replace(' ', '')).replace(/(?<![\p{L}])xe (máy|đạp)(?![\p{L}])/gu, 'xe xe$1').match(/\p{L}{2,}/gu) || []).filter((t) => !TU_NOI.has(t));
const tiLeDaNoi = (tu, khach) => (tu.length ? tu.filter((t) => khach.has(t)).length / tu.length : 1);
const CUNG_DON_VI = { cm3: 'cc', l: 'cc', ml: 'cc', 'lít': 'cc', w: 'kw', hp: 'kw', btu: 'kw', kva: 'kw', mm: 'm', cm: 'm', dm: 'm', g: 'kg', 'tấn': 'kg', '\u0025': 'phần trăm' };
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
    nhanNhom.set(n4, { nhan: new Set([...ds].filter(Boolean).map(gotNhan)), vatLieu: RE_VAT_LIEU.test(s), congDung: RE_CONG_DUNG.test(s) });
  }
  return nhanNhom.get(n4);
}

/** Bỏ chú thích trong ngoặc, kể cả ngoặc lồng; "Poly (vinyl clorua)" là tên chất nên giữ. */
const boNgoac = (s) => { let c = String(s); for (let i = 0; i < 3 && c.includes('('); i++) c = c.replace(/(?<!poly)(?<!poly )\([^()]*\)/giu, ' '); return c.replace(/\s{2,}/gu, ' ').replace(/ (?=[,;])/gu, ''); };

/** Phần khẳng định của một giả định: bỏ ngoặc và mọi thứ từ chữ phủ định đầu tiên ("vải không dệt", "thép không gỉ" là tên vật liệu, không phải phủ định). */
const phanKhangDinh = (g) => boNgoac(String(g).normalize('NFC')).split(/(?<![\p{L}])(?:không(?!\s+(?:dệt|gỉ))|trừ|chưa|ngoại trừ|chứ)(?![\p{L}])|;/iu)[0].trim();

const RE_LOAI_KHAC = /^loại khác$/iu;
// Dòng gom phần còn lại: "Loại khác", "Loại khác, hoạt động bằng điện", "Ghế khác", "Micro loại khác". Không gồm "Tượng nhỏ và các đồ trang trí khác": dòng đó gọi tên hàng.
const RE_CON_LAI = /(?<![\p{L}])loại khác(?![\p{L}])|^(?:(?!(?:và|hoặc)\s)\p{L}+\s+){1,6}khác(?=\s*\(|,|$)|^các\s+(?:\p{L}+\s+){1,14}khác(?=\s*[(,;]|$)|(?<![\p{L}])khác(?=\s+(?:trừ|ngoài|hoặc\s+(?:\p{L}+\s+){1,4}khác)(?![\p{L}]))/iu; // "bút chì và bút màu khác trừ …", "máy đóng gói khác hoặc bao gói khác"
const RE_NOI_VE_DIEN = /(?<![\p{L}])(?:điện|pin|ắc quy|động cơ|motor|led|usb|electric|bằng tay|thủ công)(?![\p{L}])|\d\s*(?:v|w|kw|a|mah)(?![\p{L}])/iu;
const RE_DAU_DIEU_KIEN = /^(?:(?:loại|các loại|các sản phẩm|sản phẩm|hàng)\s+)?(?:khác,?\s+)?(?:dùng|sử dụng|để|của|phù hợp|có|đã|chưa|không|bằng|từ|dạng|ở dạng)(?![\p{L}])/iu;
const RE_DUNG_CHO = /(?<![\p{L}])(?:dùng (?:cho|trong|để)|sử dụng (?:cho|trong|để)|loại để|phù hợp (?:để|cho|với))\s+(?:[^,;(]{0,40}?(?<![\p{L}])cho\s+)?([^,;(]+)/iu; // "dùng để tạo động lực cho các loại xe" → "các loại xe"
const RE_PHU_DINH_BIEU = /(?<![\p{L}])(?:không(?!\s+(?:quá|dệt|gỉ))|chưa|trừ)\s+(?:các loại\s+|loại\s+)?([^,;(]+)/iu;
const RE_THUOC_NHOM = /(?:của|cho)\s+(?:\p{L}+\s+){1,5}?thuộc (?:các )?(?:phân )?nhóm\s+(\d{2}\.?\d{2}(?:\.?\d{2})?)/iu;
const TU_RONG = new Set(['gia', 'công', 'máy', 'khác', 'thuộc', 'nhóm', 'phân', 'thiết', 'bị', 'dụng', 'cụ', 'sử', 'lắp', 'đã', 'chưa', 'không']);
const tuRieng = (s) => tachTu(s).filter((t) => !TU_RONG.has(t));
const goiTen = (s) => String(s || '').normalize('NFC').replace(/^[\s-]+/u, '').replace(/[\s:]+$/u, '').replace(/\(\*\)|\(SEN\)/gu, '').replace(/\s{2,}/gu, ' ').trim();
/** Có một vế (ngăn bởi "hoặc", "và", dấu phẩy) mà khách đã nói từ nửa số chữ. */
const daNoiMotVe = (s, khach) => { const ve = String(s).split(/[,;]|\s(?:hoặc|và)\s/u).map(tuRieng).filter((x) => x.length); return !ve.length || ve.some((x) => tiLeDaNoi(x, khach) >= 0.5); };

const duongBieu = new Map();
/** Các dòng biểu thuế từ dưới nhóm 4 số tới mã: mỗi dòng một câu kèm câu của các dòng cùng cấp. */
function duongToiMa(ma) {
  if (duongBieu.has(ma)) return duongBieu.get(ma);
  const di = (nut) => {
    const con = conTrucTiepBieu(nut);
    for (const c of con) {
      const tiep = c === `bieu:${ma}` ? [] : di(c);
      if (!tiep) continue;
      // Dòng cuối trong các dòng cùng cấp mà có chữ "khác" cũng là dòng gom phần còn lại (cách biểu thuế xếp dòng).
      const nhan = goiTen(chu(c)); const conLai = RE_CON_LAI.test(nhan) || (c === con[con.length - 1] && con.length > 1 && /(?<![\p{L}])khác(?=\s*[(,;]|$)/iu.test(nhan));
      return [{ nhan, conLai, anhEm: con.filter((x) => x !== c).map((x) => goiTen(chu(x))) }, ...tiep];
    }
    return null;
  };
  const d = (/^\d{8}$/.test(ma) && di(`bieu:${ma.slice(0, 4)}`)) || [];
  duongBieu.set(ma, d);
  return d;
}

/** Các dòng có tên đứng cùng cấp với những dòng "còn lại" trên đường tới mã, gần mã nhất đứng trước: hàng phải không thuộc dòng nào trong đó. */
const dongCungCap = (duong) => [...new Set([...duong].reverse().filter((d) => d.conLai).flatMap((d) => d.anhEm))].filter((x) => !RE_LOAI_KHAC.test(x));

const RE_BANG_TU = /(?<![\p{L}])(?:bằng|từ)(?![\p{L}])/iu;
/** Tên hàng của nhóm hoặc phân nhóm được nhắc bằng số ("84.28", "8413.50"). */
const tenNut = (so) => { const m = so.replace(/\D/g, ''); const c = goiTen(chu(`bieu:${m}`)); return c && !RE_LOAI_KHAC.test(c) && !RE_DAU_DIEU_KIEN.test(c) ? c : goiTen(chu(`bieu:${m.slice(0, 4)}`)); }; // "Bằng gỗ" không phải tên hàng
const catGon = (t, n) => { const x = t.split(/(?<!poly)(?<!poly )\(/iu)[0].trimEnd(); return x.length <= n ? x : `${x.slice(0, n).replace(/\s+\S*$/u, '')}…`; };

// Vật liệu theo nghĩa: "nhựa" là plastic, "inox" cũng là thép, "gỗ dán" cũng là gỗ. Chữ không có ở đây thì là chính nó.
const NGHIA_VAT_LIEU = [
  [LOP_VAT_LIEU[0], ['plastic']], [/^(?:inox|thép không gỉ)$/iu, ['inox', 'thép']], [/^(?:mdf|ván ép|gỗ dán|gỗ)$/iu, ['gỗ']], [/^(?:bông|cotton)$/iu, ['bông']], [/^(?:cao su|latex)$/iu, ['cao su']],
  [/^(?:thủy tinh|thuỷ tinh|kính)$/iu, ['thủy tinh']], [/^(?:đồng|đồng thau|đồng đỏ)$/iu, ['đồng']], [/^(?:lụa|tơ tằm)$/iu, ['tơ tằm']],
];
const vatLieuCua = (s) => new Set(LOP_VAT_LIEU.flatMap((re) => String(s).toLowerCase().replace(/thép không gỉ/g, 'inox').match(re) || []).flatMap((w) => (NGHIA_VAT_LIEU.find(([re]) => w.search(re) >= 0) || [null, [w]])[1]));
// Nhóm gom hàng theo vật liệu: "Các sản phẩm khác bằng plastic", "Các sản phẩm bằng gỗ khác".
const RE_NHOM_CON_LAI = /^(?:các\s+)?(?:sản phẩm|đồ|đồ vật|vật phẩm|mặt hàng|hàng hoá|hàng hóa)\s+(?:khác|bằng\s+[^;(]{1,60}?\s+khác)(?![\p{L}])/iu;
const RE_BANG_CHAT = /(?<![\p{L}])(?:bằng|từ)\s+(?!\d|(?:cách|phương pháp|việc|tay|máy|chìa|mọi)(?![\p{L}])).+?(?=\s+(?:và các|và mũ|của|có|đã|chưa|dùng|(?<!kim\s+)loại|thu được)(?![\p{L}])|[.]|$)/giu;
// "hoạt động bằng đồng xu", "bọc bằng cao su", "có nền bằng giấy" không nói món hàng làm bằng gì.
const RE_BANG_KHONG_PHAI_CHAT = /(?<![\p{L}])(?:động|hành|bọc|nền|phủ|tráng|tẩm|lót|gắn|khảm|nối|lõi|mặt|đỡ|trí|in|dán|ngoài|kết hợp|đánh bóng)$/iu;
const RE_VE_TA_THEM = /^\s*(?:đã|chưa|có|được|dùng|để|loại|kể cả|dạng|ở dạng)(?![\p{L}])/iu;
const lopCua = (s) => LOP_VAT_LIEU.filter((re) => s.search(re) >= 0);
const coTenChat = (s) => lopCua(s).length > 0 || /xenlulo/iu.test(s);
// Cụm chỉ gồm tên vật liệu ("bằng sắt hoặc thép", "bằng gốm, sứ"). "Bằng gỗ hoặc bằng các loại vật liệu có chất gỗ khác", "bằng rơm rạ … kết khối" không gọn được
// thành một điều khách hiểu, nên không nói gì về vật liệu của nhóm đó.
const CHAT = '(?:plastic|cao su(?: lưu hóa| cứng)?|da thuộc(?: tổng hợp)?|da tổng hợp|gỗ|bột giấy|giấy|bìa|gốm|sứ|thủy tinh|xi măng|sắt|thép|đồng|nhôm|kẽm|kim loại cơ bản|kim loại quý|kim loại dát phủ kim loại quý|vật liệu dệt)';
const RE_CHI_CHAT = new RegExp(`^bằng ${CHAT}(?:(?:,| hoặc)(?: bằng)? ${CHAT})*$`, 'iu');
/**
 * Vật liệu do chính tên nhóm 4 số đòi ("bằng plastic") mà khách chưa nói; `hoi`: nhóm chỉ gom hàng theo vật liệu (39.26, 73.26) nên phải hỏi, nhóm khác thì nói rõ là đủ.
 * Chỉ đọc chương 39 đến 83 (thành phẩm xếp theo vật liệu; từ chương 84 xếp theo chức năng), và chỉ khi mọi chỗ trong tên nhóm nói cùng một vật liệu, gọn trong RE_CHI_CHAT.
 */
function vatLieuCuaNhom(ma, q, duong) {
  const n4 = Number(String(ma).slice(0, 4));
  // Dòng bên dưới đã nói vật liệu riêng ("Từ tre" trong nhóm đồ gỗ) thì dòng đó mới là điều phải xét.
  if (n4 < 3916 || n4 > 8399 || !duong.length || duong.some((d) => /^(?:loại khác,\s*)?(?:bằng|từ)(?![\p{L}])/iu.test(d.nhan) && coTenChat(d.nhan))) return null;
  let ten = boNgoac(goiTen(chu(`bieu:${String(ma).slice(0, 4)}`))); const thay = [];
  // Giày dép xếp theo mũ giày; đế bằng gì không quyết mã nhóm.
  const giay = /mũ giày bằng/iu.test(ten); if (giay) ten = ten.replace(/^.*?mũ giày (?=bằng)/iu, '');
  for (const phan of ten.split(';')) {
    const ve = phan.split(/(?<![\p{L}])(?:trừ|ngoài các|không)(?![\p{L}])/iu)[0].split(',');
    const chiChat = (v) => /\p{L}/u.test(v) && !RE_VE_TA_THEM.test(v) && coTenChat(v);
    for (const [i, v] of ve.entries()) for (const m of v.matchAll(RE_BANG_CHAT)) {
      const truoc = v.slice(0, m.index).trim(); const sau = ve.slice(i + 1); const k = sau.findIndex((x) => !chiChat(x)); const tiep = k < 0 ? sau : sau.slice(0, k);
      // "váy ngủ, áo ngủ bằng vải mỏng, áo choàng": vế giữa chỉ tả món của vế đó, nên không nói được cho cả nhóm.
      if (RE_BANG_KHONG_PHAI_CHAT.test(truoc)) continue;
      // "bằng thép có đầu bịt đồng", "bằng cao su chưa lưu hóa": phần đi liền sau cũng là điều kiện, bỏ nó đi thì câu thành sai.
      if (/^\s+(?:có|đã|chưa|thu được)(?![\p{L}])/iu.test(v.slice(m.index + m[0].length))) return null;
      if (i && truoc && !sau.slice(tiep.length).every((x) => !x.trim() || RE_VE_TA_THEM.test(x))) return null;
      const cau = [m[0].trim(), ...tiep.map((x) => x.trim())].join(', ').replace(/\s+khác$/iu, '');
      if (/^bằng các vật liệu$/iu.test(cau)) continue; // 39.26: "… bằng các vật liệu khác của các nhóm từ 39.01 đến 39.14"
      if (!RE_CHI_CHAT.test(cau)) return null;
      thay.push({ cau, lop: lopCua(cau) });
    }
  }
  if (!thay.length || thay.some((t) => t.lop.some((re) => q.search(re) >= 0)) || !thay.every((t) => t.lop.some((re) => thay[0].lop.includes(re)))) return null;
  return { cau: `${giay ? 'mũ giày ' : ''}${thay[0].cau}`, hoi: RE_NHOM_CON_LAI.test(ten) };
}

/** Dòng kể nhiều món ("Bàn chải đánh răng, chổi xoa bọt cạo râu … dùng cho người") mà khách gọi đúng tên một món thì công dụng ở cuối đã rõ. */
const goiTenTrongDay = (s, khach) => { const mon = s.split(/[,;]|\s(?:hoặc|và)\s/u).map(tuRieng).filter((x) => x.length); return mon.length > 2 && mon.some((x) => x.length > 1 && tiLeDaNoi(x, khach) === 1); };
/** "có hoặc không chứa bộ lưu trữ" không ràng buộc gì. */
const boTuyChon = (s) => s.split(/(?<=[,;])/u).map((v) => { const [dau, ...bo] = v.split(RE_CUM_TUY_CHON); return bo.length ? dau.replace(/\(\s*$/u, '') + (/[,;]\s*$/u.exec(v) || [''])[0] : v; }).join(' ');
/** Dòng này nói "đã lắp ráp" mà một dòng cùng cấp nói "chưa lắp ráp". */
const vetDoiLap = (nhan, anhEm) => {
  const tu = tuRieng((/(?:^|[,;]\s*)(?:loại\s+)?(?:đã|có|được)\s+([^,;(]+)/iu.exec(boTuyChon(nhan)) || [])[1] || '');
  return tu.length > 0 && anhEm.some((x) => { const p = RE_PHU_DINH_BIEU.exec(boTuyChon(x)); const co = new Set(p ? tachTu(p[1]) : []); return tu.every((t) => co.has(t)); }) ? tu : [];
};
/** Dòng đặt điều kiện phủ định cho hàng ("Chưa ghi", "Loại khác, không có động cơ"), không phải dòng gọi tên hàng có chữ "không" ở giữa ("đồ chơi hình con vật không phải hình người"). */
const laDieuKienPhuDinh = (nhan) => { const s = boTuyChon(nhan); return RE_PHU_DINH_BIEU.test(s) && (RE_DAU_DIEU_KIEN.test(s) || /[,;]\s*(?:nhưng\s+)?(?:chưa|không)(?![\p{L}])/iu.test(s)); };
/** Khách nói ngược điều kiện của dòng: "chưa lắp ráp" với "Còi, đã lắp ráp"; "có ren" với "Không có ren". */
function noiNguoc(nhan, q) {
  for (const [, dau, noi] of boTuyChon(nhan).matchAll(/(?:^|[,;]\s*|\s(?:và|nhưng)\s+)(?:(?:loại|(?:các\s+)?sản phẩm|các loại)\s+)?(đã|được|có|chưa|không)\s+(?:(?:có|được|bị)\s+)?([^,;()]+)/giu)) {
    const cum = noi.trim().split(/\s+(?:hoặc|và|với|bằng|để|ở|bởi|theo|trên|trong|nhưng)\s+/u)[0].split(/\s+/).slice(0, 3).join('\\s+').toLowerCase(); if (cum.length < 2 || /[^\p{L}\\+]/u.test(cum)) continue;
    const phu = `(?<![\\p{L}])(?:chưa|không)\\s+(?:(?:có|được|bị)\\s+)?${cum}(?![\\p{L}])`;
    const co = `(?<!(?:chưa|không)\\s+(?:(?:có|được|bị)\\s+)?)(?<![\\p{L}])(?:đã|có|được)\\s+(?:(?:có|được|bị)\\s+)?${cum}(?![\\p{L}])`;
    if (new RegExp(/^(?:chưa|không)$/iu.test(dau) ? co : phu, 'iu').test(q)) return true;
  }
  return false;
}

/** Loại điều kiện của một dòng biểu mà khách chưa nói tới; null = dòng chỉ gọi tên hàng, hoặc khách đã nói. */
function dieuKienChuaNoi(cauBieu, { q, khach, soKhach }, anhEm = []) {
  const nhan = boTuyChon(cauBieu);
  if (noiNguoc(nhan, q)) return 'noiNguoc';
  if (daiLuong(nhan).some((d) => !soKhach.has(d))) return 'so';
  if (/hoạt động bằng điện|(?:dụng cụ|thiết bị|đồ dùng)[^,;]{0,30}điện tử/iu.test(nhan) && !RE_NOI_VE_DIEN.test(q)) return 'dien';
  if (/chỉ để sử dụng với các nguồn sáng đi-ốt phát quang/iu.test(nhan)) return /(?<![\p{L}])led(?![\p{L}])|phát quang/iu.test(q) ? null : 'led';
  const phu = RE_PHU_DINH_BIEU.exec(nhan);
  if (phu) {
    // "Không có ren" chia dòng với "đã được ren" thì phải hỏi; "không kết hợp với dụng cụ khác" không có dòng nào nói ngược lại thì là hàng thường.
    const tu = tuRieng(phu[1]);
    if (tu.length && tiLeDaNoi(tu, khach) <= 0.5 && anhEm.some((x) => { const co = new Set(tachTu(x.replace(RE_PHU_DINH_BIEU, ' '))); return tu.every((t) => co.has(t)); })) return 'phuDinh';
  }
  const nhom = RE_THUOC_NHOM.exec(nhan);
  if (nhom) {
    const chuNhom = tachTu(tenNut(nhom[1])); const tuKhach = tachTu(q); const capKhach = new Set(tuKhach.slice(1).map((t, i) => `${tuKhach[i]} ${t}`));
    return chuNhom.some((t, i) => i && capKhach.has(`${chuNhom[i - 1]} ${t}`)) ? null : 'mayChu';
  }
  const vatLieu = RE_BANG_TU.test(nhan) ? LOP_VAT_LIEU.filter((re) => nhan.search(re) >= 0) : [];
  if (vatLieu.length && !vatLieu.some((re) => q.search(re) >= 0)) return 'vatLieu';
  const dung = RE_DUNG_CHO.exec(nhan);
  if (dung && !daNoiMotVe(dung[1], khach) && !goiTenTrongDay(nhan.slice(0, dung.index), khach)) return 'congDung';
  return !vatLieu.length && !dung && !phu && RE_DAU_DIEU_KIEN.test(nhan) && !daNoiMotVe(nhan, khach) ? 'dacDiem' : null;
}

/** Dòng cùng cấp nào phải hỏi mới loại được: nó đòi con số, điện, chất liệu mà khách chưa nói gì; hoặc lời khách chạm một phần công dụng của nó. */
function hoiVeAnhEm(x, loi) {
  // "Đèn gắn gầm xe" chạm một phần "dùng cho xe máy": phải hỏi xe gì. Không chạm chữ nào ("đèn dùng cho sân bay") thì hàng không thuộc dòng đó.
  const noiDung = (RE_DUNG_CHO.exec(x) || [])[1] || ''; // "dùng cho điện áp không quá 60 V" là con số, không phải công dụng
  const congDung = /\d/.test(noiDung) ? [] : tuRieng(noiDung);
  const dung = tiLeDaNoi(congDung, loi.khach);
  if (congDung.length && !loi.khach.has(congDung[0])) return null;
  // Khách đã nói chất liệu, mà không chữ nào có trong dòng này ("áo polyester" với "từ ramie, lanh hoặc tơ tằm"): không thuộc dòng đó.
  const vatLieuKhach = vatLieuCua(loi.q); const trung = RE_BANG_TU.test(x) ? [...vatLieuCua(x)].some((w) => vatLieuKhach.has(w)) : false;
  if (RE_BANG_TU.test(x) && vatLieuKhach.size && !trung) return null;
  const loai = dieuKienChuaNoi(x, loi);
  if (['so', 'dien', 'vatLieu'].includes(loai)) return loai;
  // Dòng chỉ gọi vật liệu ("Bằng plastic") mà khách nói đúng vật liệu đó ("khung ghế nhựa"): không được nói hàng không thuộc dòng đó. "Bùi nhùi bằng thép" gọi tên món khác thì không tính.
  if (trung && !loai && /^(?:loại\s+)?(?:khác,?\s+)?(?:bằng|từ)(?![\p{L}])/iu.test(x)) return 'vatLieu';
  return congDung.length && dung > 0 && !RE_THUOC_NHOM.test(x) ? 'congDung' : null;
}

const RE_SO_NHOM = /(?:(?:thuộc|của)\s+)?(?:các\s+)?(?:phân\s+)?(?:nhóm|chương)\s+\d{2}[\d.]*(?:(?:\s*,\s*|\s+(?:hoặc|và|đến)\s+)(?:nhóm\s+)?\d{2}[\d.]+)*|(?:thuộc\s+)?(?<!\d)(?:\d{2}|\d{4})\.\d{2}(?:\.\d{2})*(?!\d)(?![\d.]*\s*(?:mm|m|kg|v|w|kw|lít|psi))/giu;
/** Câu để hỏi khách: thay "của máy thuộc nhóm 84.28" bằng tên hàng của nhóm, bỏ chú thích trong ngoặc và mọi số nhóm (khách không biết số nhóm). */
function cauHoiDuoc(cau) {
  let c = String(cau).replace(new RegExp(`${RE_THUOC_NHOM.source}.*$`, 'iu'), (_, n) => `của ${catGon(tenNut(n).toLowerCase(), 110)}`);
  c = boNgoac(c);
  // Vế có số nhóm: "không thuộc nhóm 59.03" bỏ cả phần phủ định, "là bơm thuộc phân nhóm 8413.50" chỉ bỏ phần số.
  return c.replace(RE_SO_NHOM, '\u0001').split(/(?<=[;,])\s+/u).map((v) => (v.includes('\u0001') ? v.replace(/(?:^|\s+)(?:(?:và|hay|hoặc|nhưng)\s+)?(?:không|trừ)(?![\p{L}]).*$/iu, '').replace(/\u0001/g, '').trim() : v))
    .filter((v) => /\p{L}{2}/u.test(v)).join(' ').replace(/\s{2,}/gu, ' ').replace(/\s+(?=[,;])/gu, '').replace(/[\s.,;:]+$/u, '');
}

/**
 * @param {string} cauKhach mọi điều khách đã nói (tên, mô tả, chất liệu, công dụng)
 * @param {{ma: string, giaDinh?: string[]}} ketLuan
 * @returns {string[]} dữ kiện quyết mã khách chưa nói, mỗi loại một câu; rỗng = tên và lời khách đã đủ
 */
function duKienChuaNoi(cauKhach, ketLuan) {
  const ma = String((ketLuan && ketLuan.ma) || '').replace(/\D/g, '');
  const loi = docKhach(cauKhach);
  const { q, khach } = loi;
  const quyet = chuCungNhom(ma);
  const thieu = {};
  const ghi = (loai, cau) => { if (!thieu[loai]) thieu[loai] = cau; };
  const ve = ((ketLuan && ketLuan.giaDinh) || []).flatMap((g) => String(g).normalize('NFC').split(/\s+;\s+/)).map((x) => x.trim()).filter(Boolean);
  // Dữ kiện của lô ghi ngắn gọn hơn, nên xét trước; cùng loại thì không hỏi lại bằng câu dài.
  for (const v of ve) {
    const m = RE_PHAN_LO.exec(v);
    if (!m) continue;
    const loai = m[1].toLowerCase();
    if (loai === 'chất liệu' && quyet.vatLieu) {
      const phan = m[2].split(/[,;+/]|\s(?:và|kết hợp)\s/u).map(tachTu).filter((x) => x.length);
      if (phan.some((x) => tiLeDaNoi(x, khach) <= 0.5)) ghi('vatLieu', v);
    } else if (loai === 'công dụng' && quyet.congDung && tiLeDaNoi(tuRieng(m[2]), khach) === 0) ghi('congDung', v);
  }
  // Điều kiện do chính biểu thuế đặt ra trên đường tới mã. Dòng "Loại khác" trần thì xét con số, điện, chất liệu mà dòng cùng cấp đòi.
  const duong = duongToiMa(ma);
  for (const { nhan, anhEm } of duong) { const loai = RE_LOAI_KHAC.test(nhan) ? null : dieuKienChuaNoi(nhan, loi, anhEm); if (loai) ghi(loai, cauHoiDuoc(nhan)); }
  const tenNhom = goiTen(chu(`bieu:${ma.slice(0, 4)}`));
  if (noiNguoc(tenNhom, q)) ghi('noiNguoc', cauHoiDuoc(tenNhom)); // "tấm phim chưa phơi sáng" với nhóm phim "đã phơi sáng"
  const nhomVatLieu = vatLieuCuaNhom(ma, q, duong);
  if (nhomVatLieu?.hoi) ghi('vatLieu', cauHoiDuoc(nhomVatLieu.cau));
  for (const x of dongCungCap(duong)) { const loai = hoiVeAnhEm(x, loi); if (loai) ghi(loai, `không phải "${cauHoiDuoc(x)}"`); }
  for (const v of ve) {
    if (RE_PHAN_LO.test(v) || quyet.nhan.has(gotNhan(v))) continue; // chữ của dòng biểu đã xét ở đường tới mã
    const p = phanKhangDinh(v);
    if (!p) continue;
    if (quyet.vatLieu && LOP_VAT_LIEU.some((re) => p.search(re) >= 0 && q.search(re) < 0)) ghi('vatLieu', cauHoiDuoc(v));
    const chuMay = /(?<![\p{L}])bộ phận(?:\s+\p{L}+){0,3}?\s+(?:của|cho|trong)\s+(.+)$/iu.exec(p);
    if (chuMay && tiLeDaNoi(tachTu(chuMay[1]), khach) === 0) { ghi('mayChu', cauHoiDuoc(v)); continue; }
    // Câu của mô hình (không phải tên dòng biểu) gần như không dính tới lời khách: nó tả một món cụ thể hơn món khách nói
    // ("Trục cơ" ↔ "trục truyền động trạm bơm nhũ tương").
    const chuP = tachTu(p);
    if (chuP.length >= 3 && !daiLuong(p).length && !RE_THONG_THUONG.test(v) && tiLeDaNoi(chuP, khach) <= 0.25 && !daNoiMotVe(p, khach)) ghi('moTa', cauHoiDuoc(v));
  }
  return [...new Set(Object.values(thieu))].filter(Boolean);
}

const docKhach = (cauKhach) => { const q = String(cauKhach || '').normalize('NFC').toLowerCase(); return { q, khach: new Set(tachTu(q)), soKhach: new Set(daiLuong(q)) }; };

/**
 * Điều không phải hỏi nhưng phải NÓI RÕ khi dùng mã (quyết định 24/11): các dòng cùng cấp mà mã này ngầm loại ra, và điều kiện phủ định của
 * chính đường tới mã mà không dòng nào nói ngược lại ("chưa ghi"), vật liệu do tên nhóm đòi.
 * @returns {string[]} tối đa hai câu: hàng là loại nào, hàng không phải những dòng nào
 */
function giaDinhTuBieu(cauKhach, ma) {
  const loi = docKhach(cauKhach);
  const duong = duongToiMa(String(ma || '').replace(/\D/g, ''));
  const khongPhai = dongCungCap(duong).filter((x) => !hoiVeAnhEm(x, loi)).map((x) => catGon(cauHoiDuoc(x), 60)).filter((x) => x.length > 3);
  const doiLap = (d) => { const tu = vetDoiLap(d.nhan, d.anhEm); return tu.length > 0 && tiLeDaNoi(tu, loi.khach) <= 0.5; };
  const phaiLa = duong.filter((d) => (!d.conLai && laDieuKienPhuDinh(d.nhan) && !dieuKienChuaNoi(d.nhan, loi, d.anhEm)) || doiLap(d)).map((d) => catGon(cauHoiDuoc(d.nhan), 80));
  const nhomVatLieu = vatLieuCuaNhom(String(ma).replace(/\D/g, ''), loi.q, duong);
  if (nhomVatLieu && !nhomVatLieu.hoi) phaiLa.unshift(catGon(cauHoiDuoc(nhomVatLieu.cau), 60));
  const [la, khong] = [[...new Set(phaiLa)], [...new Set(khongPhai)]];
  return [...(la.length ? [`hàng là loại ${la.map((x) => `"${x}"`).join(', ')}`] : []),
    ...(khong.length ? [`hàng không phải ${khong.slice(0, 4).map((x) => `"${x}"`).join(', ')}${khong.length > 4 ? ` và ${khong.length - 4} dòng có tên khác` : ''}`] : [])];
}

/** Gom mọi dữ kiện đã biết về hàng (chất liệu, công dụng, thông số…, tên trường nào cũng nhận) thành một câu để đối chiếu. */
const gomLoiKhach = (dk) => (dk && typeof dk === 'object' ? Object.values(dk).flat().filter((x) => typeof x === 'string' && x).join(' ; ') : '');

module.exports = { duKienChuaNoi, giaDinhTuBieu, gomLoiKhach };
