// lib/tri-thuc/ten-tu-thong-bao.js — #2987: rút TÊN BỔ TRỢ từ mô tả hàng của thông báo phân loại (TB-TCHQ), tất định, 0 LLM.
//
// Vì sao: phễu tìm nhóm bằng cách so chữ. Người khai gọi hàng bằng tên ngoài đời (tên thương mại, tên hoá chất, tên tiếng
// Anh), luật gọi bằng tên loại. Thông báo phân loại là chỗ Hải quan đã nối hai cách gọi đó cho từng mặt hàng. Mô-đun này
// rút hai lớp tên từ một mô tả:
//   TEN_KHAI : đầu cụm của tên người khai ghi (và tên trong ngoặc ngay sau nó);
//   BAN_CHAT : đầu cụm của câu bản chất Hải quan tự ghi (đoạn cuối sau dấu gạch).
// Tên rút ra CHỈ là tên bổ trợ gắn vào dòng biểu thuế mà thông báo đã kết luận (ADR-0005: lời giải thích gắn vào nút luật,
// không phải bảng từ khoá sang nhóm, không phải công tắc chọn mã). Chỉ đúc từ nửa DUC của lib/tri-thuc/chia-doi-tb-tchq.js.
//
// Mô-đun thuần: không đọc tệp, không mạng. Mọi khuôn đều có neo hoặc trần độ dài (quy tắc 6b).
'use strict';

const SO_TU_TOI_DA = 6;

const chuan = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/[“”„‟"«»®™]/g, ' ').replace(/\s+/g, ' ').trim();

// Đoạn mở đầu bằng các cụm này là khuôn của hồ sơ xác định trước mã số, không phải tên hàng.
const DOAN_KHUON = /^(?:tóm tắt mô tả|theo hồ sơ|thành phần, cấu tạo|cơ chế hoạt động|thông số kỹ thuật|công dụng|quy cách|mục đích|hàm lượng|thông tin mặt hàng|ký, mã hiệu|nhà sản xuất|xuất xứ|tên thương mại|tên gọi theo cấu tạo|đơn vị tính|\(chi tiết)/;
// Tiền tố không mang nghĩa hàng, bóc từng cái một ở đầu đoạn (vòng lặp bên dưới, mỗi lượt bóc ít nhất một ký tự).
const TIEN_TO = [
  /^[\s\-–—.:;,+*]/, /^\d{1,3}[.)]\s/, /^mục \d{1,3}\s?:/, /^tờ khai hải quan\s?:?/, /^nguyên liệu thực phẩm\s?[:-]?/, /^nltp\s/,
  /^nlsx thuốc\s?:?/, /^phụ gia thực phẩm\s?[:-]/, /^thực phẩm bvsk\s?:?/, /^thực phẩm bảo vệ sức khỏe\s?:?/, /^mẫu yêu cầu phân tích là/, /^#&/,
];
// Chỗ tên hàng kết thúc: dấu câu, hoặc từ mở đầu phần thuộc tính (dạng, công dụng, thành phần, quy cách, số đo).
const CAT = /[,(;:.[]| - | — |\/| có | dùng | dạng | đã | chưa | được | gồm | chứa | loại | hiệu | mã | model | size | kích | quy | số | thành | hàm | do | với | để | trong | \d/;
const TU_CUOI_BO = new Set(['từ', 'có', 'là', 'và', 'của', 'cho', 'trong', 'dùng', 'được', 'tạo', 'các', 'những', 'bằng', 'hoặc', 'theo', 'khác', 'chính', 'làm', 'để', 'với', 'loại', 'dạng']);
// Tên doanh nghiệp không được vào kho; "hàng hóa" là chữ khuôn; "@" và dãy từ 9 chữ số (thư điện tử, mã số thuế, số tờ khai) cũng chặn.
const CAM = /công ty|cty|tnhh|co\.?,? ?ltd|\bjsc\b|\bcorp\b|\binc\b|hàng hóa|hàng hoá|@|\d{9}/;
const CO_CHU = /\p{L}{3}/u;
// Mở đầu thế này là lời nói về công dụng hoặc số thứ tự mục, không phải tên hàng.
const MO_DAU_KHONG_PHAI_TEN = /^(?:nguyên liệu|nguyên phụ liệu|npl|nl|mặt hàng|sản phẩm|hàng mới|vật tư|phụ tùng thay thế)(?: |$)/;

/** Đầu cụm của một đoạn mô tả: chuỗi tên (chữ thường) hoặc '' khi đoạn là khuôn, quá dài hoặc không ra tên. */
function dauCum(doan) {
  let t = chuan(doan).slice(0, 400);
  for (let lap = 0; lap < 40; lap += 1) {
    const k = TIEN_TO.find((re) => re.test(t));
    if (!k) break;
    t = t.replace(k, '').trimStart();
  }
  if (!t || DOAN_KHUON.test(t)) return '';
  const tu = ` ${t} `.split(CAT)[0].trim().split(' ').filter(Boolean);
  if (tu.length > SO_TU_TOI_DA) return ''; // cụm dài hơn trần là một câu tả, không phải tên; cắt cụt sẽ ra tên què
  while (tu.length && TU_CUOI_BO.has(tu[tu.length - 1])) tu.pop();
  return tu.join(' ');
}

/** Tên đủ điều kiện làm tên bổ trợ: có chữ, không dính tên doanh nghiệp, từ hai từ trở lên (một từ thì phải dài từ 7 ký tự). */
function tenHopLe(ten) {
  return Boolean(ten) && CO_CHU.test(ten) && !CAM.test(ten) && !MO_DAU_KHONG_PHAI_TEN.test(ten) && (ten.split(' ').length >= 2 || [...ten].length >= 7);
}

const TACH_DOAN = / — | - |\. - /;
const TRONG_NGOAC = /\(([^()]{3,60})\)/g;

/**
 * Các tên rút được từ một mô tả hàng của thông báo. Trả mảng [{ ten, lop: 'TEN_KHAI' | 'BAN_CHAT' }], không lặp tên.
 */
function tenTuMoTa(moTa) {
  const ra = new Map();
  const doan = String(moTa == null ? '' : moTa).slice(0, 4000).split(TACH_DOAN).map((x) => x.trim()).filter(Boolean);
  if (!doan.length) return [];
  const them = (ten, lop) => { if (tenHopLe(ten) && !ra.has(ten)) ra.set(ten, lop); };
  them(dauCum(doan[0]), 'TEN_KHAI');
  for (const m of doan[0].matchAll(TRONG_NGOAC)) them(dauCum(m[1]), 'TEN_KHAI');
  for (let i = doan.length - 1; i >= 1; i -= 1) {
    const t = dauCum(doan[i]);
    if (t) { them(t, 'BAN_CHAT'); break; }
  }
  return [...ra.entries()].map(([ten, lop]) => ({ ten, lop }));
}

const LA_CHU = /[\p{L}\p{N}\p{M}]/u;
/** Cụm `k` nằm trọn (đủ ranh giới chữ hai bên) trong chuỗi `q`; cả hai đã qua chuan(). */
function namTron(k, q) {
  for (let i = q.indexOf(k); i >= 0; i = q.indexOf(k, i + 1)) {
    const truoc = i > 0 ? q[i - 1] : '';
    const sau = i + k.length < q.length ? q[i + k.length] : '';
    if (!(truoc && LA_CHU.test(truoc)) && !(sau && LA_CHU.test(sau))) return true;
  }
  return false;
}

/**
 * Đúc tên bổ trợ từ một tập bản ghi thông báo (người gọi đã lọc: chỉ nửa DUC, bỏ bản ghi hỏng).
 *   banGhi: [{ ma, so, moTa }]  — ma là mã 8 số thông báo kết luận, so là số thông báo.
 * Hai lớp lọc, đều tất định:
 *   1. ĐỘ THUẦN, tính ngay trên tập này: một tên chỉ được giữ khi MỌI mô tả có chứa trọn tên đó thuộc cùng một nhóm 4 số.
 *      Tên xuất hiện ở từ hai nhóm trở lên là tên chung (không phân biệt được nhóm) và bị bỏ.
 *   2. CHỮ LUẬT DÙNG CHUNG (cần `tuLuatTheoNhom`: Map nhóm 4 số -> Set các từ trong chữ biểu thuế của nhóm đó, kể cả các dòng
 *      con): nếu MỌI từ của tên đều có trong chữ luật của một nhóm KHÁC nhóm thông báo kết luận thì tên chỉ là chất liệu, dạng
 *      hàng mà luật dùng cho nhiều nhóm ("thép cuộn không hợp kim", "ống thép không gỉ"). Những nhóm đó luật tách bằng thông
 *      số chứ không bằng tên; gắn tên vào một nhóm sẽ kéo lệch hàng của nhóm anh em. Tên như vậy bị bỏ.
 * Trả { ten: [{ ma, ten, lop, so:[…], hoTro }], thongKe } — xếp ổn định theo ma rồi theo tên.
 */
function ducTen(banGhi, { tuLuatTheoNhom = null } = {}) {
  const ds = (banGhi || []).filter((b) => b && /^\d{8}$/.test(String(b.ma)) && b.so && b.moTa)
    .map((b) => ({ ma: String(b.ma), so: String(b.so), q: chuan(b.moTa), moTa: b.moTa }));
  const ungVien = new Map(); // tên -> { lop, noi: Map(ma -> Set(so)) }
  for (const b of ds) {
    for (const { ten, lop } of tenTuMoTa(b.moTa)) {
      if (!ungVien.has(ten)) ungVien.set(ten, { lop, noi: new Map() });
      const u = ungVien.get(ten);
      if (!u.noi.has(b.ma)) u.noi.set(b.ma, new Set());
      u.noi.get(b.ma).add(b.so);
    }
  }
  const theoTuDau = new Map();
  for (const [ten, u] of ungVien) {
    const w = ten.split(' ')[0];
    if (!theoTuDau.has(w)) theoTuDau.set(w, []);
    theoTuDau.get(w).push([ten, u]);
    u.nhomChua = new Set();
    u.soMoTaChua = 0;
  }
  for (const b of ds) {
    const tu = new Set(b.q.match(/[\p{L}\p{N}\p{M}]+/gu) || []);
    for (const w of tu) {
      for (const [ten, u] of (theoTuDau.get(w) || [])) {
        if (namTron(ten, b.q)) { u.nhomChua.add(b.ma.slice(0, 4)); u.soMoTaChua += 1; }
      }
    }
  }
  const thongKe = { banGhi: ds.length, tenRut: ungVien.size, boVi2NhomTroLen: 0, boViChuLuatDungChung: 0, tenGiu: 0, dongRa: 0, theoLop: { TEN_KHAI: 0, BAN_CHAT: 0 } };
  const ten = [];
  for (const [t, u] of ungVien) {
    if (u.nhomChua.size !== 1) { thongKe.boVi2NhomTroLen += 1; continue; }
    if (tuLuatTheoNhom) {
      const nhomCuaTen = [...u.nhomChua][0];
      const tu = t.match(/[\p{L}\p{N}\p{M}]+/gu) || [];
      let dungChung = false;
      for (const [nhom, tap] of tuLuatTheoNhom) {
        if (nhom !== nhomCuaTen && tu.every((w) => tap.has(w))) { dungChung = true; break; }
      }
      if (dungChung) { thongKe.boViChuLuatDungChung += 1; continue; }
    }
    thongKe.tenGiu += 1;
    thongKe.theoLop[u.lop] += 1;
    for (const [ma, so] of u.noi) ten.push({ ma, ten: t, lop: u.lop, so: [...so].sort(), hoTro: u.soMoTaChua });
  }
  ten.sort((a, b) => (a.ma < b.ma ? -1 : a.ma > b.ma ? 1 : (a.ten < b.ten ? -1 : a.ten > b.ten ? 1 : 0)));
  thongKe.dongRa = ten.length;
  return { ten, thongKe };
}

module.exports = { SO_TU_TOI_DA, chuan, dauCum, tenHopLe, tenTuMoTa, namTron, ducTen };
