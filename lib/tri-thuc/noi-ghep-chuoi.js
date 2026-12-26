// lib/tri-thuc/noi-ghep-chuoi.js — Đầu nối bộ ghép chuỗi (khế ước S9) vào /api/classify: HỎI DỮ KIỆN TRƯỚC KHI GỌI ĐỘNG CƠ.
//
// Cờ HS_GHEP_CHUOI (mặc định TẮT; chỉ `on` mới bật). Tắt: hàm trả null ngay, /api/classify chạy y như cũ.
// Bật, và lượt gọi thuộc KÊNH CHỮ TỰ DO của Cổng (chatbot Lễ tân): trước khi gọi động cơ phân loại, chạy bộ ghép chuỗi (0 lượt
// LLM). Nếu luật dừng S7 nói còn câu dữ kiện đáng hỏi thì trả NGAY `NEED_FACTS` kèm MỘT câu; ngược lại để động cơ chạy như cũ và
// gắn khối `ghepChuoi` (nhóm đã xét, nhóm đã loại kèm căn cứ) vào phản hồi.
//
// Kênh này không gửi dữ kiện có khoá: Cổng nối câu trả lời của khách vào tên hàng dưới dạng "<tên hàng> | Bổ sung: <chữ khách>".
// Vì vậy mỗi lượt gọi được DỰNG LẠI từ đầu (không trạng thái): tách phần mô tả gốc và từng lần bổ sung, chạy lại từng lượt; với
// câu đã hỏi ở lượt trước, đọc câu trả lời trong chữ bổ sung bằng luật tất định (khớp nhãn lựa chọn, có/không, số kèm đơn vị).
// Đọc được thì thành dữ kiện với bằng chứng là chính chữ khách; không đọc được thì ghi "không rõ" để câu đó không bị hỏi lại.
// Chữ bổ sung có nội dung riêng thì được thêm vào mô tả để phễu đọc; chữ chỉ là câu trả lời trần thì không (xem chiLaCauTraLoi).
//
// Không dựng chữ câu hỏi: `questionVi` là `noiDung` của câu do cửa S8 / bộ đi bậc đưa ra, nối thêm nhãn các lựa chọn của chính câu đó.
'use strict';

const { moSoCa, nhanTraLoi } = require('./hoi-thoai');
const { chayMotLuotGhepChuoi } = require('./ghep-chuoi');
const { TRUC_THONG_SO, TRUC_TRANG_THAI } = require('./soi-truc');
const { boGachDau } = require('./bo-di-bac/cay-va-vet');
const { choNguoiXemLai } = require('../bang-trang-thai-phan-loai');
const { chiThemChuDem } = require('../vi-tokens');
const { traLoiCoKhong, khoaFact, cungChuCau } = require('../doc-tra-loi-bo-sung');

const PHIEN_BAN = 'noi-ghep-chuoi@9';
const TACH_BO_SUNG = ' | Bổ sung: ';
/** Số câu mỗi lượt ở kênh chữ tự do: một câu thì câu trả lời "có / không" của khách không thể bị gán nhầm câu. */
const SO_CAU_MOI_LUOT = 1;
/** Trần số lần bổ sung được dựng lại (tên hàng qua Cổng bị cắt ở 500 ký tự nên thực tế ít hơn). */
const TRAN_BO_SUNG = 6;
/** Trần số dữ kiện tự đọc từ chữ khách đã có trước khi dừng hỏi, tránh vòng lặp vô hạn. */
const TRAN_TU_DOC = 12;
/**
 * Trần độ dài một câu hỏi của chặng ghép chuỗi ở kênh chữ tự do, kể cả phần lựa chọn. Đây là trần ĐỘ DỄ ĐỌC, không phải trần
 * hiển thị của kênh: câu dài của chặng này là câu chép nguyên một mô tả trong chú giải, khách không trả lời nổi.
 * Lịch sử: 160 ký tự tới sáng 14/12/2026 (khi đó cũng là trần hiển thị của Lễ tân); nâng lên 480 trưa 14/12 theo trần hiển thị
 * mới của Lễ tân (zalo-bot PR #397); thử lại trên chatbot thật cùng ngày thì "bóng đèn led" nhận liên tiếp ba câu luật dài hơn
 * 200 ký tự, câu thứ ba hỏi về "driver động cơ bước/servo", trong khi với trần 160 cùng mặt hàng đi hai câu ngắn tới 8539.52.
 * Trả về 160. Trần hiển thị của kênh (480) chỉ còn là chặn trên: không bao giờ đặt trần này cao hơn nó.
 */
const DAI_CAU_KENH = 160;
/** Trần số câu trả lời có khoá nhận trong một lượt gọi, và trần độ dài từng phần. Cùng số với đề xuất của Cổng (ozplugin). */
const TRAN_TRA_LOI_CO_KHOA = 10;
const DAI_KHOA_TOI_DA = 120;
const DAI_CHU_TOI_DA = 1200;

const mang = (x) => (Array.isArray(x) ? x : []);
const chuan = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Chỉ `on` mới bật. Mọi giá trị khác là tắt. */
function ghepChuoiBat(env = process.env) {
  return String((env && env['HS_GHEP_CHUOI']) || '').trim().toLowerCase() === 'on';
}

/** Các trường của thân yêu cầu mà kênh chữ tự do được phép mang. Mọi trường KHÁC có giá trị là dấu hiệu của bên gọi khác. */
const TRUONG_DUOC_PHEP = new Set(['tenHang', 'name', 'productName', 'chatLieu', 'material', 'congDung', 'purpose', 'customerDescription', 'traLoiGhepChuoi']);
/** Trường có giá trị thật: không null, không sai, không chuỗi rỗng, không mảng rỗng, không đối tượng rỗng. */
const coGiaTri = (v) => !(v == null || v === false || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length)
  || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length));

/**
 * Lượt gọi có thuộc kênh chữ tự do của Cổng không. Dùng DANH SÁCH TRẮNG, không dùng danh sách chặn: thân yêu cầu chỉ được mang
 * tên hàng, chất liệu, công dụng, và `traLoiGhepChuoi` (câu trả lời có khoá cho chính các câu của đầu nối này). ERP cũng đi qua khoá `cong-oz` nhưng luôn mang thêm trường khác (đường mặc định gửi
 * `attributes: { evidence, auto }`; ngoài ra có `thongSo`, `facts`, `duKien`, mã nhà cung cấp, tên ngoại ngữ, trường hồ sơ khai
 * báo…) và có luồng hỏi đáp riêng: không đụng tới. Trường lạ chưa biết tên cũng rơi vào "không thuộc kênh" — quên khai một trường
 * thì đầu nối đứng ngoài, không phải chen vào. Hệ quả: lượt chatbot có kèm thương hiệu hoặc model (đi trong `attributes`) cũng
 * không được hỏi trước. Debug và lượt bench bỏ qua.
 */
function thuocKenhChuTuDo({ kenhGoi, body, debug, holdout } = {}) {
  if (kenhGoi !== 'cong-oz' || debug || holdout) return false;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  return Object.keys(body).every((k) => TRUONG_DUOC_PHEP.has(k) || !coGiaTri(body[k]));
}

/** Tách "<mô tả gốc> | Bổ sung: a | Bổ sung: b" thành mô tả gốc và các lần bổ sung, theo thứ tự. */
function tachBoSung(tenHang) {
  const [goc, ...boSung] = String(tenHang == null ? '' : tenHang).slice(0, DAI_CHU_TOI_DA).split(TACH_BO_SUNG);
  return { goc: goc.trim(), boSung: boSung.map((x) => x.trim()).filter(Boolean).slice(0, TRAN_BO_SUNG) };
}

const TU_CO = ['có', 'co', 'phải', 'đúng', 'vâng', 'dạ có', 'yes', 'rồi', 'đã'];
const TU_KHONG = ['không', 'khong', 'ko', 'chưa', 'chua', 'no', 'không phải', 'dạ không'];
const batDauBang = (s, ds) => ds.some((t) => s === t || s.startsWith(`${t} `) || s.startsWith(`${t},`) || s.startsWith(`${t}.`));
const DOI_MM = { mm: 1, cm: 10, m: 1000 };

// Câu chọn nhánh của biểu thuế: nhãn là cả một dòng luật, dòng này hay chứa chữ của dòng kia, nên không dò cụm trong lời khách. Chỉ nhận khi
// lời khách là đúng một nhãn cộng chữ đệm ("hàng này là … ạ"). Phủ định, phân vân, so sánh đều để lại chữ khác nên tự rơi về không rõ.
const RE_KHOA_CHON_NHANH = /^(?:chon_(?:duoi|chuong)|cuaA_bac\d)_/;

/**
 * Đọc câu trả lời cho MỘT câu hỏi đóng trong chữ khách. Trả { giaTri, trich } hoặc null khi không chắc.
 * Thứ tự: (1) đúng một nhãn lựa chọn xuất hiện nguyên trong chữ khách (câu chọn nhánh của biểu thuế: chữ khách là đúng một nhãn, cho
 * phép thêm chữ đệm); (2) câu hai lựa chọn CO / KHONG và chữ khách mở đầu bằng
 * có / không; (3) lựa chọn dạng khoảng số (DUOI_x, TU_x, TU_x_DEN_DUOI_y) và chữ khách có đúng một số kèm đơn vị mm, cm, m.
 */
function docTraLoi(cau, chuKhach) {
  const goc = String(chuKhach == null ? '' : chuKhach).slice(0, DAI_CHU_TOI_DA);
  const s = chuan(goc);
  const lc = mang(cau && cau.luaChon);
  if (!s || lc.length < 2) return null;
  const khopNhan = RE_KHOA_CHON_NHANH.test(String(cau.khoa || ''))
    ? lc.filter((o) => chiThemChuDem(s, chuan(o.labelVi)))
    : lc.filter((o) => { const n = chuan(o.labelVi); return n.length >= 4 && s.includes(n); });
  if (khopNhan.length === 1) return { giaTri: String(khopNhan[0].value), trich: String(khopNhan[0].labelVi) };
  if (khopNhan.length > 1) return null;
  const giaTri = lc.map((o) => String(o.value));
  if (lc.length === 2 && giaTri.includes('CO') && giaTri.includes('KHONG')) {
    const tuDau = goc.trim().split(/\s+/).slice(0, 2).join(' ');
    if (batDauBang(s, TU_KHONG)) return { giaTri: 'KHONG', trich: tuDau };
    if (batDauBang(s, TU_CO)) return { giaTri: 'CO', trich: tuDau };
    return null;
  }
  if (giaTri.every((v) => /^(?:DUOI_|TU_)\d/.test(v))) {
    const so = [...s.matchAll(/(\d{1,6}(?:[.,]\d{1,3})?)\s{0,2}(mm|cm|m)\b/g)];
    if (so.length !== 1) return null;
    const mm = Number(so[0][1].replace(',', '.')) * DOI_MM[so[0][2]];
    if (!Number.isFinite(mm)) return null;
    const soCua = (x) => Number(String(x).replace(',', '.'));
    for (const o of lc) {
      const v = String(o.value);
      let m = /^DUOI_(\d+(?:,\d+)?)$/.exec(v);
      if (m && mm < soCua(m[1])) return { giaTri: v, trich: so[0][0] };
      m = /^TU_(\d+(?:,\d+)?)_DEN_DUOI_(\d+(?:,\d+)?)$/.exec(v);
      if (m && mm >= soCua(m[1]) && mm < soCua(m[2])) return { giaTri: v, trich: so[0][0] };
      m = /^TU_(\d+(?:,\d+)?)$/.exec(v);
      if (m && mm >= soCua(m[1])) return { giaTri: v, trich: so[0][0] };
    }
  }
  return null;
}

// ── Đọc dữ kiện từ chữ khách đã có trước khi hỏi (thẻ #3072) ─────────────────────────────────────────────────
const TRUC_THONG_SO_MAP = new Map(mang(TRUC_THONG_SO).map((t) => [String(t.ten), t]));
const TRUC_TRANG_THAI_MAP = new Map(mang(TRUC_TRANG_THAI).map((t) => [String(t.ten), t]));

/**
 * Danh sách từ chỉ trục gắn với từng trục thông số trong SOI_TRUC. Trục nào chưa có ở đây thì KHÔNG tự đọc từ lời mở đầu.
 * Giữ cùng rào chắn âm như soi-truc.js (ví dụ không lấy "dạ dày", "chiều rộng bề mặt", "diện tích mặt cắt ngang", điện áp phụ).
 */
const TU_CHI_TRUC_THONG_SO = {
  CHIEU_RONG: {
    tu: ['chiều rộng', 'khổ rộng', 'bề rộng', 'rộng'],
    chanTruoc: /(?:mở|phổ|băng|diện)\s$/iu,
    chanSauTu: /^\s+bề\s+mặt\b/iu,
  },
  CHIEU_DAY: {
    tu: ['chiều dày', 'độ dày', 'bề dày', 'dày'],
    chanTruoc: /\bdạ\s$/iu,
  },
  DINH_LUONG: {
    tu: ['trọng lượng', 'định lượng'],
  },
  DUNG_TICH_CHUA: {
    tu: ['dung tích chứa', 'thể tích chứa', 'sức chứa', 'dung tích'],
    chanSauDonVi: /^[\/]/,
  },
  KICH_THUOC_MAT_CAT: {
    tu: ['kích thước mặt cắt ngang', 'mặt cắt ngang'],
    chanTruoc: /(?:diện tích|tiết diện)(?: của)?\s$/iu,
    chanSauDonVi: /^(?:[\d²³^\/]|\s+vuông(?![\p{L}]))/u,
  },
  DUONG_KINH_NGOAI: {
    tu: ['đường kính ngoài', 'đk ngoài', 'outer diameter'],
    sauTuTuyChon: '(?:\\s{0,2}\\(?od\\)?)?',
    chanSauDonVi: /^(?:[\d²³^\/]|\s+vuông(?![\p{L}]))/u,
  },
  DIEN_AP: {
    tu: ['điện áp định mức', 'điện áp làm việc', 'điện áp sử dụng', 'điện áp hoạt động', 'điện áp', 'điện thế', 'rated voltage', 'operating voltage', 'working voltage'],
    chanTruoc: /(?:mạch điều khiển|cuộn đóng|cuộn cắt|cuộn hút|cuộn dây|nguồn điều khiển|nguồn nuôi|mạch phụ|phụ trợ|đầu vào|đầu ra|thứ cấp|cách điện|chịu xung|thử nghiệm|đánh thủng)(?:[,:]| có| dùng| với| ở)?\s$/iu,
    chanSauDonVi: /^(?:\/|-[\p{L}\d])/u,
  },
};

const THOAT_REGEX = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LA_KHOANG_SO = (lc) => lc.length >= 2 && lc.every((o) => /^(?:DUOI_|TU_|KHONG_QUA_|TREN_)\d/.test(String(o && o.value)));
const LA_CO_KHONG = (cau) => {
  const lc = mang(cau && cau.luaChon);
  if (lc.length !== 2) return false;
  const gt = lc.map((o) => String(o && o.value).toUpperCase()).sort().join('|');
  if (gt === 'CO|KHONG' || gt === 'NO|YES') return true;
  const nh = lc.map((o) => chuan(o && o.labelVi)).sort().join('|');
  return nh === 'có|không';
};

/**
 * Phân tích số nguyên / số thập phân / số hàng nghìn có dấu chấm dạng "1.200" (chỉ nhận khi kết bằng .d00 và không thuộc trục
 * mỏng dễ nhầm phần nghìn mm). Trả số hữu hạn hoặc null nếu mơ hồ (ví dụ "1.219").
 */
function phanTichSoTruc(raw, tenTruc) {
  const s = String(raw || '').trim();
  if (/^\d{1,6}$/.test(s)) return Number(s);
  if (/^\d{1,6}[.,]\d{1,2}$/.test(s)) return Number(s.replace(',', '.'));
  if (/^0[.,]\d{3}$/.test(s)) return Number(s.replace(',', '.'));
  if (tenTruc !== 'CHIEU_DAY' && /^[1-9]\d{0,2}(?:\.\d{3})*\.\d00$/.test(s)) {
    return Number(s.replace(/\./g, ''));
  }
  return null;
}

/** Ánh xạ giá trị đã quy đổi về đúng nhãn khoảng số của câu hỏi. */
function khopKhoangSoVoiCau(giaTriChuan, luaChon) {
  if (!Number.isFinite(giaTriChuan)) return null;
  const soCua = (x) => Number(String(x).replace(',', '.'));
  for (const o of mang(luaChon)) {
    const v = String((o && o.value) || '');
    let m = /^DUOI_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan < soCua(m[1])) return v;
    m = /^KHONG_QUA_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan <= soCua(m[1])) return v;
    m = /^TU_(\d+(?:,\d+)?)_DEN_DUOI_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan >= soCua(m[1]) && giaTriChuan < soCua(m[2])) return v;
    m = /^TU_(\d+(?:,\d+)?)_DEN_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan >= soCua(m[1]) && giaTriChuan <= soCua(m[2])) return v;
    m = /^TREN_(\d+(?:,\d+)?)_DEN_DUOI_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan > soCua(m[1]) && giaTriChuan < soCua(m[2])) return v;
    m = /^TREN_(\d+(?:,\d+)?)_DEN_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan > soCua(m[1]) && giaTriChuan <= soCua(m[2])) return v;
    m = /^TU_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan >= soCua(m[1])) return v;
    m = /^TREN_(\d+(?:,\d+)?)$/.exec(v);
    if (m && giaTriChuan > soCua(m[1])) return v;
  }
  return null;
}

const MAU_TRUC_SO_CACHE = new Map();
function mauTrucSoCho(tenTruc) {
  if (MAU_TRUC_SO_CACHE.has(tenTruc)) return MAU_TRUC_SO_CACHE.get(tenTruc);
  const truc = TRUC_THONG_SO_MAP.get(tenTruc);
  const cauHinh = TU_CHI_TRUC_THONG_SO[tenTruc];
  if (!truc || !cauHinh || !Array.isArray(cauHinh.tu) || !cauHinh.tu.length || !truc.doi) {
    MAU_TRUC_SO_CACHE.set(tenTruc, null);
    return null;
  }
  const cumTu = [...cauHinh.tu].sort((a, b) => b.length - a.length).map(THOAT_REGEX).join('|');
  const donVi = Object.keys(truc.doi).sort((a, b) => b.length - a.length).map(THOAT_REGEX).join('|');
  const sauTu = cauHinh.sauTuTuyChon || '';
  const re = new RegExp(
    `(?<![\\p{L}\\p{N}])((?:${cumTu})${sauTu}(?:\\s{0,2}(?:là|:|=))?\\s{0,2}(\\d{1,6}(?:[.,]\\d{1,3})?)\\s{0,2}(${donVi}))(?![\\p{L}\\p{N}])`,
    'giu',
  );
  const res = { truc, cauHinh, re };
  MAU_TRUC_SO_CACHE.set(tenTruc, res);
  return res;
}

const RE_SAU_SO_MO_HO = /^\s{0,2}(?:[-–—~÷x×*]|(?<![\p{L}])(?:đến|tới|to|hoặc|hay)(?![\p{L}])|(?<![\p{L}])(?:và|and)\s{1,2}\d)/iu;
/**
 * Trường hợp 1: Câu thông số theo trục (nguồn SOI_TRUC, lựa chọn khoảng số).
 * Chữ khách phải có ĐÚNG MỘT số kèm đơn vị đứng ngay sau từ chỉ trục; hai số cùng trục hoặc số trần hoặc dải/bộ kích thước thì bỏ qua.
 */
function docThongSoTrucTuChu(cau, cacDoan) {
  if (!cau || cau.nguon !== 'SOI_TRUC' || !String(cau.khoa || '').startsWith('truc:')) return null;
  const lc = mang(cau.luaChon);
  if (!LA_KHOANG_SO(lc)) return null;
  const tenTruc = String(cau.khoa).slice(5);
  const dinhNghia = mauTrucSoCho(tenTruc);
  if (!dinhNghia) return null;
  const { truc, cauHinh, re } = dinhNghia;
  const toanBo = cacDoan.map((d) => chuan(d)).join(' ; ');
  if (typeof truc.moHo === 'function' ? truc.moHo(toanBo) : (truc.moHo && truc.moHo.test(toanBo))) return null;

  const khopHopLe = [];
  for (const doanRaw of cacDoan) {
    const doan = String(doanRaw || '').slice(0, 4000);
    if (!doan.trim()) continue;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(doan)) !== null) {
      const trichGoc = m[1];
      const truoc = doan.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
      const sau = doan.slice(m.index + trichGoc.length, m.index + trichGoc.length + 24);
      if (cauHinh.chanTruoc && cauHinh.chanTruoc.test(truoc)) continue;
      if (cauHinh.chanSauTu && cauHinh.chanSauTu.test(doan.slice(m.index, m.index + 32))) continue;
      if (cauHinh.chanSauDonVi && cauHinh.chanSauDonVi.test(sau)) return null;
      if (RE_SAU_SO_MO_HO.test(sau)) return null;
      const soRaw = m[2];
      const dvRaw = chuan(m[3]);
      if (!(dvRaw in truc.doi)) continue;
      const giaTriSo = phanTichSoTruc(soRaw, tenTruc);
      if (giaTriSo == null) return null;
      khopHopLe.push({
        giaTriChuan: giaTriSo * truc.doi[dvRaw],
        trich: trichGoc.replace(/\s+/g, ' ').trim(),
      });
      if (khopHopLe.length > 1) return null;
    }
  }
  if (khopHopLe.length !== 1) return null;
  const ma = khopKhoangSoVoiCau(khopHopLe[0].giaTriChuan, lc);
  if (!ma) return null;
  return { giaTri: ma, trich: khopHopLe[0].trich };
}

const NHAN_VET_BO_QUA = new Set([
  'loại khác', 'khác', 'chất liệu khác', 'trường hợp khác', 'trường hợp còn lại',
  'nhóm khác', 'dạng khác', 'các loại khác', 'bộ phận', 'phụ kiện', 'hàng hóa khác',
]);
const RE_PHU_DINH_TRUOC = /(?:^|[\s,;.(])(?:không|không phải|không thuộc|không được|không qua|không làm từ|chưa|chưa phải|chưa thuộc|chưa được|chưa qua|trừ|ngoài|khác với|hoặc|hay|\/)\s$/iu;
const RE_PHAN_VAN_SAU = /^\s{0,2}(?:hoặc|hay|\/)/iu;
const cumAnhEmCuaNhan = (nhanChuan) => {
  const tap = new Set();
  if (nhanChuan && !NHAN_VET_BO_QUA.has(nhanChuan)) tap.add(nhanChuan);
  const boNgoac = nhanChuan.replace(/\([^()]{0,120}\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (boNgoac && boNgoac !== nhanChuan && boNgoac.split(/\s+/).length >= 2 && !NHAN_VET_BO_QUA.has(boNgoac)) {
    tap.add(boNgoac);
  }
  for (const phan of boNgoac.split(/\s+(?:hoặc|hay)\s+|\s*\/\s*/)) {
    const p = phan.trim();
    if (p.length >= 6 && p.split(/\s+/).length >= 2 && !NHAN_VET_BO_QUA.has(p)) tap.add(p);
  }
  return [...tap];
};

function timCumTrongDoan(cacDoan, cumChuan) {
  if (!cumChuan) return null;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${THOAT_REGEX(cumChuan)})(?![\\p{L}\\p{N}])`, 'giu');
  const boQuaPhuDinhTruoc = /^(?:không|chưa)\b/iu.test(cumChuan);
  let trichDau = null;
  for (const doanRaw of cacDoan) {
    const doan = String(doanRaw || '').slice(0, 4000);
    if (!doan.trim()) continue;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(doan)) !== null) {
      const truoc = doan.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
      const sau = doan.slice(m.index + m[1].length, m.index + m[1].length + 16);
      if (RE_PHAN_VAN_SAU.test(sau)) return { moHo: true };
      if (!boQuaPhuDinhTruoc && RE_PHU_DINH_TRUOC.test(truoc)) return { moHo: true };
      if (!trichDau) trichDau = m[1].replace(/\s+/g, ' ').trim();
    }
  }
  return trichDau ? { moHo: false, trich: trichDau } : null;
}

/**
 * Trường hợp 2: Câu chọn theo nhãn (không phải Có / Không, không phải khoảng số, không phải chọn dòng biểu thuế dài).
 * Đúng một nhãn lựa chọn của câu xuất hiện nguyên văn trong chữ khách, và không nhãn anh em nào khác xuất hiện.
 */
function docChonTheoNhanTuChu(cau, cacDoan) {
  if (!cau || LA_CO_KHONG(cau)) return null;
  const lc = mang(cau.luaChon);
  if (lc.length < 2 || LA_KHOANG_SO(lc)) return null;
  const khoa = String(cau.khoa || '');
  if (khoa.startsWith('chon_duoi_') || khoa.startsWith('cuaA_')) return null;

  if (cau.nguon === 'SOI_TRUC' && khoa.startsWith('truc:')) {
    const trucTt = TRUC_TRANG_THAI_MAP.get(khoa.slice(5));
    if (trucTt && trucTt.moHo) {
      const toanBo = cacDoan.map((d) => chuan(d)).join(' ; ');
      if (typeof trucTt.moHo === 'function' ? trucTt.moHo(toanBo) : trucTt.moHo.test(toanBo)) return null;
    }
  }

  const ungVien = [];
  for (const o of lc) {
    if (!o || o.value == null || String(o.value) === '__KHAC__' || String(o.value) === 'KHONG_RO') continue;
    const nhanRaw = String(o.labelVi || '').trim();
    if (/^-\s/.test(nhanRaw)) continue;
    const n = chuan(nhanRaw);
    if (n.length < 4 || n.split(/\s+/).length < 2 || NHAN_VET_BO_QUA.has(n)) continue;
    const kq = timCumTrongDoan(cacDoan, n);
    if (kq && kq.moHo) return null;
    if (kq) ungVien.push({ o, trich: kq.trich });
  }
  if (ungVien.length !== 1) return null;

  const chon = ungVien[0];
  for (const o2 of lc) {
    if (o2 === chon.o) continue;
    const n2 = chuan(o2 && o2.labelVi);
    for (const cum2 of cumAnhEmCuaNhan(n2)) {
      if (chuan(chon.o.labelVi).includes(cum2)) continue;
      if (timCumTrongDoan(cacDoan, cum2)) return null;
    }
  }
  return { giaTri: String(chon.o.value), trich: chon.trich };
}

/**
 * Thử đọc câu trả lời cho một câu hỏi sắp gửi khách từ CHỮ KHÁCH ĐÃ CÓ (lời mở đầu, chatLieu, congDung, phần bổ sung).
 * Chỉ đọc trong hai trường hợp chắc chắn (thông số theo trục SOI_TRUC; chọn theo nhãn không phải Có / Không).
 */
function docDuKienMoDau(cau, chuHoacDoan) {
  const cacDoan = (Array.isArray(chuHoacDoan) ? chuHoacDoan : [chuHoacDoan])
    .map((x) => String(x == null ? '' : x).slice(0, 4000))
    .filter((x) => x.trim().length >= 2);
  if (!cau || !cacDoan.length) return null;
  if (mang(cau.luaChon).length < 2) return null;
  return docThongSoTrucTuChu(cau, cacDoan) || docChonTheoNhanTuChu(cau, cacDoan);
}

/** Lấy các đoạn chữ khách trong sổ ca (`vai === 'KHACH'`, chưa gắn `traLoiCho`) và thử đọc dữ kiện cho `cau`. */
function docDuKienTuSoCa(cau, soCa) {
  const doanKhach = mang(soCa && soCa.vanBanKhach)
    .filter((v) => v && v.vai === 'KHACH' && !mang(v.traLoiCho).length)
    .map((v) => String(v.chu || ''));
  return docDuKienMoDau(cau, doanKhach);
}

/** Chữ câu hỏi gửi khách: `noiDung` của câu, nối nhãn các lựa chọn của chính câu đó. */
const chuCauGui = (c) => `${String(c.noiDung).trim()} (${mang(c.luaChon).map((o) => String(o.labelVi || o.value)).filter(Boolean).join(' / ')})`;
/**
 * Câu dài quá trần của kênh thì không hỏi (truyền cho bộ ghép chuỗi qua `locCauHoi`). `tran` chỉ đổi trong test. Ô lối ra của cửa S8 là
 * một cụm ngắn cố định nên không tính vào trần: thêm nó không được làm rơi câu vẫn hỏi được (câu dạng nhựa ba ô dài 147 ký tự).
 */
const locCauQuaDai = (tran = DAI_CAU_KENH) => (c) => (chuCauGui({ ...c, luaChon: mang(c.luaChon).filter((o) => String(o.value) !== '__KHAC__') }).length > tran ? 'QUA_DAI_CHO_KENH' : null);
/**
 * Kênh khách chỉ hỏi về ĐẶC ĐIỂM CỦA HÀNG (kích thước, cách gia công, có hay không có một bộ phận…). Câu NHẬN DIỆN — câu Có / Không
 * hỏi hàng LÀ một thứ khác: "Hàng có phải là "<nguyên văn một mô tả trong chú giải của nhóm khác>" không?", "Hàng là bộ điện
 * thoại?", "Chỉ là bộ phận chuyển mạch đơn giản…?" — không hỏi khách: đó là đọc luật của nhóm khác cho khách nghe và bắt khách tự đối chiếu, trong khi khách đã nói hàng
 * là gì. Thử chatbot thật 14/12/2026 (9 cuộc hỏi): "bàn phím máy tính có dây" bị hỏi có phải "Máy tính (calculator), máy kế toán,
 * máy tính tiền" không; "tai nghe bluetooth" bị hỏi "Hàng là bộ điện thoại?"; "ghế văn phòng xoay" bị hỏi có phải đệm ghế trình
 * bày riêng không. Thước đo hội thoại cùng ngày (kịch bản nháp, khách trả lời hoàn hảo): câu ở bậc nhóm phần lớn là loại này mà
 * chỉ 30 trên 1.239 ca thu về một nhóm. Phân biệt hàng với mô tả của nhóm khác là việc của động cơ chạy ngay sau đó, trên chính
 * mô tả của khách. Câu về đặc điểm ("Chiều rộng…", "Nguồn sáng LED có chứa…", "Hàng đã lên men chưa?") vẫn hỏi.
 * Khuôn chỉ soi chữ câu hỏi do máy dựng từ sổ tay (không soi chữ khách), neo đầu câu, không lượng từ lồng nhau.
 */
const KHUON_CAU_NHAN_DIEN = /^(?:(?:hàng(?:\s{1,3}(?:hoá|hóa|này))?|sản phẩm(?:\s{1,3}này)?)\s{1,3})?(?:có phải\s{1,3})?(?:chỉ\s{1,3})?là\s/iu;
function laCauNhanDien(c) {
  const v = mang(c && c.luaChon).map((o) => String(o.value)).sort();
  return v.length === 2 && v[0] === 'CO' && v[1] === 'KHONG' && KHUON_CAU_NHAN_DIEN.test(String((c && c.noiDung) || '').trim().slice(0, 200));
}
/**
 * Câu Có / Không mà "Có" chỉ giữ MỘT nhóm và nhóm đó không phải nhóm đang đứng đầu thứ tự đọc: câu đang hỏi "hàng có phải thật
 * ra là thứ của nhóm khác không" ("ốp lưng điện thoại bằng nhựa" bị hỏi "Hòm, vali hoặc túi xách tay?"; "áo thun nam" bị hỏi
 * về áo sơ mi). Cùng bản chất với câu nhận diện nhưng viết dạng cụm danh từ nên khuôn chữ không bắt được; nhận ra bằng cấu trúc.
 * Câu mà "Có" giữ nhóm đứng đầu (xác nhận một đặc điểm của thứ khách nói: "Nguồn sáng LED có chứa…?", "đã lên men chưa?") và
 * câu nhiều lựa chọn (thông số theo trục) không thuộc loại này.
 */
function laCauHoiSangNhomKhac(c, conSong) {
  const v = mang(c && c.luaChon).map((o) => String(o.value)).sort();
  if (!(v.length === 2 && v[0] === 'CO' && v[1] === 'KHONG')) return false;
  const giuCo = mang((mang(c.luaChon).find((o) => String(o.value) === 'CO') || {}).giu).map(String);
  const dau = mang(conSong).map(String)[0];
  return giuCo.length === 1 && Boolean(dau) && giuCo[0] !== dau;
}
/** `choHoi === true` (chỉ dùng khi đo và trong test) thì giữ cách cũ: câu nhận diện vẫn được hỏi. */
const locCauNhanDien = (choHoi = false) => (c, nguCanh) => {
  if (choHoi) return null;
  if (laCauNhanDien(c)) return 'CAU_NHAN_DIEN_DE_DONG_CO';
  if (laCauHoiSangNhomKhac(c, nguCanh && nguCanh.conSong)) return 'CAU_HOI_SANG_NHOM_KHAC';
  // Câu MỘT CHIỀU của sổ tay (cửa S8 gắn `motChieu`): chỉ câu trả lời "Có" mới loại được nhóm, "Không" không cho biết gì. Hỏi khách
  // loại câu này phần lớn là tốn một lượt (đo 14/12/2026, người trả lời tất định: 773 câu hỏi thừa trên 1.815 ca), nên kênh khách
  // không hỏi. Hai phép lọc theo chữ ở trên đứng trước để lý do ghi trong `cauBoQua` của các câu đã bị chặn từ trước không đổi.
  if (c && c.motChieu === true) return 'CAU_MOT_CHIEU';
  // Câu đọc trục (SOI_TRUC, chọn ô và khoảng số) chỉ nói về các nhóm từ hạng 3 trở xuống của thứ tự đọc: không hỏi ("Automotive car seat
  // heater", 87.08 và 85.11 đứng đầu, bị hỏi "tươi, ướp lạnh hay đông lạnh?" vì 03.04 lọt vào cửa sổ). Chỉ xét MỘT nhóm đầu là quá rộng:
  // nhóm đầu hay sai, và câu trả lời còn đi vào bộ đi bậc và vào chữ gửi động cơ ("bông xơ", 52.10 đứng đầu, 52.03 đứng nhì: khách đáp
  // "chưa chải" là chốt được 5201.00.00). Câu đưa lên thay cũng qua luật này; nhóm đầu bị loại thì câu bị hoãn hỏi lại được.
  const hai = mang(nguCanh && nguCanh.conSong).map(String).slice(0, 2);
  const cham = mang(c && c.ungVienPhanBiet).map(String).some((m) => hai.some((d) => m.startsWith(d) || d.startsWith(m)));
  return c && c.nguon === 'SOI_TRUC' && hai.length && !cham ? 'CAU_NGOAI_HAI_NHOM_DAU' : null;
};

const TU_KHONG_RO = new Set(['không rõ', 'khong ro', 'khong_ro', 'không biết', 'khong biet']);
/**
 * Đọc trường `traLoiGhepChuoi` của thân yêu cầu: mảng { factKey, giaTri, chu? } do Cổng cộng dồn qua các lượt của cùng một mã
 * lượt. `factKey` là khoá của câu đã hỏi (`nextAction.questions[].factKey`), `giaTri` là một nhãn trong `options[]` của chính
 * câu đó hoặc "không rõ", `chu` là nguyên văn lời khách ở lượt đó. Trả Map khoá → { giaTri, chu }; mục sai dạng bị bỏ qua, mục
 * trùng khoá thì mục sau thắng. Trường sai dạng (không phải mảng) coi như không có.
 */
function docTraLoiCoKhoa(v) {
  const ra = new Map();
  for (const x of mang(v).slice(0, TRAN_TRA_LOI_CO_KHOA)) {
    if (!x || typeof x !== 'object' || typeof x.factKey !== 'string' || typeof x.giaTri !== 'string') continue;
    const khoa = x.factKey.trim().slice(0, DAI_KHOA_TOI_DA); const giaTri = x.giaTri.trim().slice(0, DAI_CHU_TOI_DA);
    if (!khoa || !giaTri) continue;
    ra.set(khoa, { giaTri, chu: typeof x.chu === 'string' ? x.chu.trim().slice(0, DAI_CHU_TOI_DA) : '' });
  }
  return ra;
}
/**
 * Câu trả lời có khoá → dữ kiện của sổ ca S7. Người trả lời ở kênh này là mô hình của bên gọi (`LLM_CUA_KHACH`), nên theo khế
 * ước S7 dữ kiện chỉ đứng được khi có LỜI KHÁCH làm bằng chứng: thiếu `chu` thì ghi "không rõ" (câu không bị hỏi lại, không
 * nhóm nào bị loại). `giaTri` phải là nhãn hoặc mã của một lựa chọn của chính câu đó; không khớp thì thử đọc như chữ tự do.
 */
function duKienTuTraLoiCoKhoa(cau, { giaTri, chu }) {
  const g = chuan(giaTri);
  if (TU_KHONG_RO.has(g)) return { khoa: cau.khoa, giaTri: 'KHONG_RO' };
  // Nhãn là nguyên văn dòng biểu thuế, có dòng trên 300 ký tự. Bên gọi có thể cắt bớt đuôi, hoặc còn giữ nhãn đời cũ có gạch đầu dòng:
  // phần đầu chỉ khớp đúng một nhãn thì nhận, còn lại ghi không rõ chứ không dò cụm con bên trong.
  const dong = chuan(boGachDau(giaTri));
  let chon = mang(cau.luaChon).find((o) => chuan(o.labelVi) === dong || chuan(o.value) === g);
  if (!chon && (dong.length >= 60 || /^\s*-/.test(giaTri))) {
    const dau = dong.length >= 60 ? mang(cau.luaChon).filter((o) => chuan(o.labelVi).startsWith(dong)) : [];
    if (dau.length !== 1) return { khoa: cau.khoa, giaTri: 'KHONG_RO' };
    [chon] = dau;
  }
  const ma = chon ? String(chon.value) : (docTraLoi(cau, giaTri) || {}).giaTri;
  if (!ma || chuan(chu).length < 2) return { khoa: cau.khoa, giaTri: 'KHONG_RO' };
  return { khoa: cau.khoa, giaTri: ma, bangChung: { loai: 'LOI_KHACH', trich: String(chu).slice(0, 300) } };
}

const chuCau = (q) => chuan(typeof q === 'string' ? q : q && (q.questionVi || q.question || q.cau)).replace(/^em chưa rõ ý này:\s*/, '');
/** Cùng một câu gửi khách. Câu của chặng ghép chuỗi và của động cơ chỉ khác phần gợi ý nối ở cuối nên câu đủ dài thì so phần đầu. */
const cungCau = (a, b) => {
  const x = chuCau(a); const y = chuCau(b);
  return Boolean(x) && (x === y || (Math.min(x.length, y.length) >= 12 && (x.startsWith(y) || y.startsWith(x))));
};
/** Lời đáp là đúng một lựa chọn mà trong lượt đó chỉ câu này có ("Có" khi hai câu cùng hỏi Có / Không thì không biết đáp câu nào). */
const dapDungCau = (cu, cau, dap) => mang(cu.options).some((o) => chiThemChuDem(chuan(traLoiCoKhong(dap) || dap), chuan(o)) && !cau.some((x) => x !== cu && mang(x.options).some((p) => chuan(p) === chuan(o))));
/** Câu này đã có ô khách đáp ({ key, labelVi }): cùng khoá, hoặc nhãn của ô chính là chữ câu này. Khoá của câu AI chỉ là đoán ("điện áp vào", "điện áp ra" chung một khoá), nên khoá ấy có ô nào kèm chữ câu hỏi thì chỉ so chữ. */
const coODap = (q, oDap) => {
  const cungKhoa = mang(oDap).filter((f) => khoaFact(f) !== '' && khoaFact(f) === (q && q.factKey));
  return (cungKhoa.length > 0 && !(q.factKeyNguon === 'llm' && cungKhoa.some((f) => f.labelVi))) || mang(oDap).some((f) => cungChuCau(f.labelVi, q && q.questionVi));
};
/**
 * Câu `q` đang ở đâu trong cuộc hỏi (#3080). `luot`: mỗi lời đáp của khách một phần tử { cau: các câu máy nhớ đã gửi ngay trước đó, dap }; `oDap`: các ô khách đã đáp.
 *  DA_DAP: đã có ô khách đáp, hoặc lời đáp khớp đúng câu này bằng nhãn, hoặc lượt chỉ gửi một câu không có lựa chọn mà khách có đáp.
 *  HOI_LAI: đã gửi một lần, chưa rõ khách đáp chưa ("để em hỏi lại"; gửi nhiều câu, khách đáp một). HET_LUOT: đã gửi hai lần. MOI: còn lại.
 */
function trangThaiCau(q, luot, oDap = []) {
  const daGui = mang(luot).map(({ cau, dap }) => ({ cu: mang(cau).find((x) => cungCau(q, x)), cau, dap })).filter((x) => x.cu);
  if (coODap(q, oDap) || daGui.some(({ cu, cau, dap }) => (mang(cu.options).length ? dapDungCau(cu, cau, dap) : cau.length === 1))) return 'DA_DAP';
  return ['MOI', 'HOI_LAI'][daGui.length] || 'HET_LUOT';
}
/**
 * Chốt cuối trước khi câu ra khách, cho câu của mọi nguồn kể cả đường lùi: chỉ gửi câu mới, và câu hỏi lại (có lời dẫn); câu trùng chữ trong
 * cùng lượt (hai dòng biểu thuế trùng tên) gửi một lần. Không còn câu nào thì chờ người xem lại, câu còn thiếu ở lại `missing`;
 * câu đã có ô khách đáp thì không còn thiếu.
 */
function boCauDaHoi(than, luot, oDap = []) {
  const qs = than && than.nextAction && Array.isArray(than.nextAction.questions) ? than.nextAction.questions : [];
  const tt = qs.map((q, i) => (qs.slice(0, i).some((x) => cungCau(x, q)) ? 'TRUNG' : trangThaiCau(q, luot, oDap)));
  if (tt.every((x) => x === 'MOI')) return than;
  const giu = qs.map((q, i) => ({ MOI: q, HOI_LAI: { ...q, questionVi: `Em chưa rõ ý này: ${q.questionVi}` } })[tt[i]]).filter(Boolean);
  const daCoO = qs.filter((q) => coODap(q, oDap)).map(chuCau);
  const kq = { ...than, nextAction: { ...than.nextAction, questions: giu }, ...(daCoO.length ? { missing: mang(than.missing).filter((m) => !daCoO.includes(chuCau(m))) } : {}) };
  return giu.length || than.status !== 'NEED_FACTS' ? kq : choNguoiXemLai(kq, `${tt.includes('HET_LUOT') ? 'Đã hỏi hai lần mà máy chưa đọc được câu trả lời cho điều còn thiếu' : 'Khách đã trả lời các câu đã hỏi nhưng máy chưa ra được một mã chắc'}: cần người xem lại lời khách trong mô tả.`);
}

/** Chữ bổ sung chỉ là câu trả lời (không mang mô tả mới): số từ không vượt quá số từ của phần đã đọc ra cộng hai từ đệm. */
const demTu = (s) => (String(s == null ? '' : s).trim().match(/\S+/g) || []).length;
const chiLaCauTraLoi = (chuBoSung, trich) => demTu(chuBoSung) <= demTu(trich) + 2;
/** Câu của luật dừng S7 → câu theo hợp đồng kết quả phân loại (docs/hop-dong/ket-qua-phan-loai.md mục 3.1). */
function cauTheoHopDong(c, i) {
  const nhan = mang(c.luaChon).map((o) => String(o.labelVi || o.value)).filter(Boolean);
  const cc = mang(c.canCuCau)[0] || {};
  return {
    attribute: String(c.khoa), questionVi: chuCauGui(c), options: nhan,
    khoa: String(c.khoa), factKey: String(c.khoa), factKeyNguon: 'ghep-chuoi',
    canCu: String(cc.nguon || cc.idCau || ''), trich: String(cc.trich || cc.nguyenVan || '').slice(0, 300),
    ungVienPhanBiet: mang(c.ungVienPhanBiet).map(String), uuTien: i + 1, batBuoc: false,
    vaiTroNguoiTraLoi: c.vaiTroNguoiTraLoi || null, hinhThucThuThap: c.hinhThucThuThap || null,
  };
}

/** Nhánh "chưa có câu hỏi phân biệt mã này với các mã còn lại" không nói gì cho khách; mã đó đã có ở `nhomConLai`. */
const coDieuKienThat = (n) => mang(n && n.neu).some((x) => x && x.khoa !== 'chuaCoCauPhanBiet');

/** Khối tóm tắt gắn vào phản hồi: máy đã xét nhóm nào, loại nhóm nào bằng căn cứ gì, dừng ở đâu. */
function khoiTomTat(kq, soLuot, duKienTuMoDau = []) {
  const g = (kq.soCa && kq.soCa.ghepChuoi) || {};
  const uv = (kq.soCa && kq.soCa.ungVien) || {};
  return {
    phienBan: PHIEN_BAN, chang: g.chang || null, loiRa: (kq.loiRa && kq.loiRa.loai) || null, lyDo: (kq.loiRa && kq.loiRa.lyDo) || null,
    soLuotDaDung: soLuot, nhomDaXet: mang(g.docDau).slice(0, 40), nhomConLai: mang(uv.conSong).map(String).slice(0, 10),
    nhomDaLoai: mang(uv.biLoai).filter((b) => b && b.bac === 4).slice(0, 20).map((b) => ({ ma: String(b.ma), duKien: mang(b.duKien).map(String), trich: String(((mang(b.canCuCau)[0]) || {}).trich || '').slice(0, 200) })),
    ...(duKienTuMoDau.length ? { duKienTuMoDau: duKienTuMoDau.slice(0, 20) } : {}),
    ...(kq.loiRa && kq.loiRa.loai === 'CO_DIEU_KIEN' ? { dapAnDieuKien: mang(kq.loiRa.dapAnDieuKien).filter(coDieuKienThat).slice(0, 12), goiYTiepTheo: kq.loiRa.goiYTiepTheo || null } : {}),
    ...(g.loiBac4 ? { loiBac4: g.loiBac4 } : {}),
    ...(mang(g.cauBoQua).length ? { cauBoQua: mang(g.cauBoQua).slice(0, 10).map((x) => ({ khoa: String(x.khoa), lyDo: String(x.lyDo) })) } : {}),
  };
}

/**
 * Thử tự đọc dữ kiện từ chữ khách đã có (lời mở đầu, chất liệu, công dụng, bổ sung có mô tả) cho các câu đang hỏi.
 * Khi đọc được, ghi thành dữ kiện bằng chứng LOI_KHACH, không tiêu tốn lượt hỏi của khách (`luotHoi.daHoi`), và chạy lại lượt.
 */
async function tuDocTruocKhiHoi({ kq, tc, coKhoa, cauDaHoi, duKienTuMoDau, daThu }) {
  let hienTai = kq;
  for (let buocTuDoc = 0; buocTuDoc < TRAN_TU_DOC; buocTuDoc += 1) {
    const dangHoi = hienTai.loiRa && hienTai.loiRa.loai === 'DUNG_HOI' ? mang(hienTai.loiRa.cauHoi).slice(0, SO_CAU_MOI_LUOT) : [];
    const c = dangHoi[0];
    if (!c || coKhoa.has(c.khoa) || daThu.has(c.khoa)) break;
    daThu.add(c.khoa);
    const d = docDuKienTuSoCa(c, hienTai.soCa);
    if (!d) break;
    const daHoiTruoc = hienTai.soCa && hienTai.soCa.luotHoi ? Number(hienTai.soCa.luotHoi.daHoi) || 0 : 0;
    const truocLen = mang(hienTai.soCa && hienTai.soCa.duKien).length;
    const sau = nhanTraLoi(hienTai.soCa, {
      duKien: [{ khoa: c.khoa, giaTri: d.giaTri, bangChung: { loai: 'LOI_KHACH', trich: d.trich } }],
    });
    if (sau.luotHoi) sau.luotHoi.daHoi = daHoiTruoc;
    const dkMoi = mang(sau.duKien)[truocLen];
    if (!dkMoi || dkMoi.hopLe !== true || dkMoi.giaTri === 'KHONG_RO') break;
    duKienTuMoDau.push({
      khoa: String(c.khoa),
      giaTri: String(d.giaTri),
      trich: String(d.trich).slice(0, 200),
    });
    const nd = String(c.noiDung || '').trim();
    if (nd) cauDaHoi.push(nd);
    hienTai = await chayMotLuotGhepChuoi(sau, tc);
  }
  return hienTai;
}

/**
 * Chạy bộ ghép chuỗi cho một lượt /api/classify của kênh chữ tự do.
 *   attrs : { tenHang, chatLieu, congDung }
 *   lichSuLuot : câu đã hỏi ngay trước từng lần bổ sung (lib/doc-tra-loi-bo-sung.js), nếu còn nhớ.
 *   body.traLoiGhepChuoi : câu trả lời có khoá (xem docTraLoiCoKhoa). Câu đang hỏi có câu trả lời có khoá thì dùng nó; câu
 *           không có thì đọc lần bổ sung bằng chữ kế tiếp như trước. Hai cách dùng lẫn trong một cuộc hỏi được.
 * Trả null khi cờ tắt hoặc lượt gọi không thuộc kênh. Ngược lại trả { hoiNgay, than?, khoi, tenHangChoDongCo?, nguonTraLoi, cauDaHoi? }:
 *   hoiNgay = true  → `than` là thân phản hồi NEED_FACTS trả ngay, không gọi động cơ;
 *   hoiNgay = false → để động cơ chạy, gắn `khoi` vào phản hồi dưới tên `ghepChuoi`.
 *   `nguonTraLoi`: mỗi đoạn trả lời trong `tenHangChoDongCo` lấy từ lần bổ sung thứ mấy (`viTri`) hay từ câu có khoá
 *   nào (`khoa`); `cauDaHoi`: chữ các câu chặng này đã hỏi hoặc tự đọc, để /api/classify biết câu nào còn được hỏi.
 * Lỗi bất kỳ: để động cơ chạy như cũ và ghi lỗi vào `khoi.loi`.
 */
async function hoiTruocBangGhepChuoi({ attrs, kenhGoi, body, debug = false, holdout = false, env = process.env, tuyChon = {}, lichSuLuot = [] } = {}) {
  if (!ghepChuoiBat(env) || !thuocKenhChuTuDo({ kenhGoi, body, debug, holdout })) return null;
  try {
    const { goc, boSung } = tachBoSung(attrs && attrs.tenHang);
    if (goc.length < 2) return null;
    const moDau = [goc, attrs.chatLieu ? `chất liệu: ${String(attrs.chatLieu).slice(0, 200)}` : '', attrs.congDung ? `công dụng: ${String(attrs.congDung).slice(0, 300)}` : ''].filter(Boolean).join(' ; ');
    let soCa = moSoCa({ maLuot: 'classify', kenh: 'CONG_MCP', nguoiTraLoi: 'LLM_CUA_KHACH', loiKhach: moDau });
    const { daiCauKenh, hoiCauNhanDien, ...tuyChonGoc } = tuyChon || {};
    const quaDai = locCauQuaDai(Number(daiCauKenh) > 0 ? Number(daiCauKenh) : DAI_CAU_KENH);
    const nhanDien = locCauNhanDien(hoiCauNhanDien === true);
    const tc = { ...tuyChonGoc, locCauHoi: (c, nguCanh) => nhanDien(c, nguCanh) || quaDai(c) };
    let kq = await chayMotLuotGhepChuoi(soCa, tc);
    const hoiDap = [];
    const cauDaHoi = []; // chữ đầy đủ của các câu đã hỏi hoặc đã tự đọc, để động cơ không hỏi lại
    const duKienTuMoDau = [];
    const daThuTuDoc = new Set();
    const coKhoa = docTraLoiCoKhoa(body && body.traLoiGhepChuoi);
    const hangCho = boSung.map((chu, viTri) => ({ chu, viTri }));
    const dangHoiCua = (k) => (k.loiRa && k.loiRa.loai === 'DUNG_HOI' ? mang(k.loiRa.cauHoi).slice(0, SO_CAU_MOI_LUOT) : []);
    kq = await tuDocTruocKhiHoi({ kq, tc, coKhoa, cauDaHoi, duKienTuMoDau, daThu: daThuTuDoc });
    for (let buoc = 0; buoc < TRAN_BO_SUNG + TRAN_TRA_LOI_CO_KHOA; buoc += 1) {
      const dangHoi = dangHoiCua(kq);
      const c = dangHoi[0];
      if (c && coKhoa.has(c.khoa)) {
        // Câu trả lời có khoá cho đúng câu đang hỏi: không phải đoán khách trả lời câu nào.
        const tl = coKhoa.get(c.khoa); coKhoa.delete(c.khoa);
        const d = duKienTuTraLoiCoKhoa(c, tl);
        cauDaHoi.push(String(c.noiDung).trim());
        // Cổng gửi cả hai cách cho cùng một lượt (chữ làm dự phòng): bỏ lần bổ sung bằng chữ trùng nguyên văn, khỏi tính hai lần. Biết chắc
        // lần bổ sung đó đáp câu khác (lượt trước hỏi câu của động cơ, khách cũng đáp "Có") thì không phải bản trùng.
        const cauLuotDo = hangCho.length ? mang((lichSuLuot[hangCho[0].viTri] || {}).questions) : [];
        const trung = tl.chu && hangCho.length && chuan(hangCho[0].chu) === chuan(tl.chu) && (!cauLuotDo.length || cauLuotDo.some((q) => q.factKey === c.khoa)) ? hangCho.shift() : null;
        hoiDap.push({ cauHoi: [String(c.noiDung).trim().slice(0, 200)], traLoi: tl.chu || tl.giaTri, nguon: { viTri: trung ? trung.viTri : null } });
        if (tl.chu && d.bangChung && !chiLaCauTraLoi(tl.chu, tl.giaTri)) {
          soCa = nhanTraLoi(kq.soCa, { loiKhach: tl.chu }); // lời khách có nội dung riêng: vào mô tả cho phễu đọc
          soCa = nhanTraLoi(soCa, { duKien: [d] });
        } else soCa = nhanTraLoi(kq.soCa, { ...(tl.chu ? { loiKhach: tl.chu } : {}), duKien: [d] });
        kq = await chayMotLuotGhepChuoi(soCa, tc);
        kq = await tuDocTruocKhiHoi({ kq, tc, coKhoa, cauDaHoi, duKienTuMoDau, daThu: daThuTuDoc });
        continue;
      }
      if (!hangCho.length) break;
      const { chu: chuBoSung, viTri } = hangCho.shift();
      const doc = dangHoi.map((cau) => ({ c: cau, d: docTraLoi(cau, chuBoSung) }));
      const duKien = doc.map(({ c: cau, d }) => (d ? { khoa: cau.khoa, giaTri: d.giaTri, bangChung: { loai: 'LOI_KHACH', trich: d.trich } } : { khoa: cau.khoa, giaTri: 'KHONG_RO' }));
      hoiDap.push({ cauHoi: dangHoi.map((cau) => String(cau.noiDung).trim().slice(0, 200)), traLoi: chuBoSung, nguon: { viTri } });
      cauDaHoi.push(...dangHoi.map((cau) => String(cau.noiDung).trim()));
      if (doc.length && doc.every(({ d }) => d && chiLaCauTraLoi(chuBoSung, d.trich))) {
        // Câu trả lời trần ("có", "cán nóng", "1200 mm"): ghi cùng dữ kiện, để chữ đó KHÔNG vào phần mô tả mà phễu đọc. Trước
        // 14/12/2026 chữ này lọt vào mô tả và làm đổi tập nhóm đọc đầu giữa chừng (trả lời "có" kéo nhóm 84.14 vào cửa sổ).
        soCa = nhanTraLoi(kq.soCa, { loiKhach: chuBoSung, duKien });
      } else {
        // Chữ bổ sung có nội dung riêng: vào mô tả trước (để bằng chứng trích từ chính chữ đó đứng được), rồi mới ghi dữ kiện.
        soCa = nhanTraLoi(kq.soCa, { loiKhach: chuBoSung });
        if (duKien.length) soCa = nhanTraLoi(soCa, { duKien });
      }
      kq = await chayMotLuotGhepChuoi(soCa, tc);
      kq = await tuDocTruocKhiHoi({ kq, tc, coKhoa, cauDaHoi, duKienTuMoDau, daThu: daThuTuDoc });
    }
    kq = await tuDocTruocKhiHoi({ kq, tc, coKhoa, cauDaHoi, duKienTuMoDau, daThu: daThuTuDoc });
    // Câu trả lời có khoá không khớp câu nào đã hỏi (khoá lạ, hoặc câu đó không còn được hỏi): không dùng để loại nhóm, nhưng
    // vẫn đưa lời khách cho động cơ đọc và ghi lại khoá để người soát thấy.
    const khongKhop = [...coKhoa.entries()].map(([khoa, tl]) => ({ khoa, traLoi: tl.chu || tl.giaTri }));
    for (const x of khongKhop) hoiDap.push({ cauHoi: [], traLoi: x.traLoi, nguon: { khoa: x.khoa } });
    const khoi = { ...khoiTomTat(kq, hoiDap.length - khongKhop.length, duKienTuMoDau), ...(khongKhop.length ? { traLoiKhongKhop: khongKhop.map((x) => x.khoa).slice(0, TRAN_TRA_LOI_CO_KHOA) } : {}) };
    // Khi động cơ chạy tiếp, nó phải biết mỗi câu trả lời cộc ("có", "500 mm") là trả lời cho câu hỏi nào.
    const tenHangChoDongCo = hoiDap.length
      ? [goc, ...hoiDap.map((x) => (x.cauHoi.length ? `Hỏi: ${x.cauHoi.join(' ')} Trả lời: ${x.traLoi}` : `Bổ sung: ${x.traLoi}`))].join(' | ').slice(0, DAI_CHU_TOI_DA)
      : null;
    const cau = kq.loiRa && kq.loiRa.loai === 'DUNG_HOI' ? mang(kq.loiRa.cauHoi).slice(0, SO_CAU_MOI_LUOT).map(cauTheoHopDong) : [];
    // Bậc 4 hỏng (loiBac4) thì câu này dựng từ nửa bảng: không hỏi khách, để động cơ chạy.
    const daQua = { nguonTraLoi: hoiDap.map((x) => x.nguon), ...(cauDaHoi.length ? { cauDaHoi } : {}) };
    if (!cau.length || khoi.loiBac4) return { hoiNgay: false, khoi, ...(tenHangChoDongCo ? { tenHangChoDongCo } : {}), ...daQua };
    return {
      hoiNgay: true, khoi, ...daQua, ...(tenHangChoDongCo ? { tenHangChoDongCo } : {}),
      than: {
        status: 'NEED_FACTS', daChot: false, results: [], candidates: [],
        review: { needed: false, reasons: [] },
        nextAction: { type: 'ASK_USER', reasonVi: 'Cần thêm một dữ kiện về hàng để phân biệt các nhóm có thể áp dụng.', questions: cau },
        ghepChuoi: khoi,
      },
    };
  } catch (e) {
    // Hỏng thì đường cũ chạy như chưa có đầu nối này; lỗi được ghi vào phản hồi, không nuốt im lặng.
    return { hoiNgay: false, khoi: { phienBan: PHIEN_BAN, loi: String((e && e.message) || e).slice(0, 200) } };
  }
}

module.exports = { PHIEN_BAN, SO_CAU_MOI_LUOT, DAI_CAU_KENH, KHUON_CAU_NHAN_DIEN, laCauNhanDien, laCauHoiSangNhomKhac, TRUONG_DUOC_PHEP, trangThaiCau, boCauDaHoi, docTraLoiCoKhoa, duKienTuTraLoiCoKhoa, ghepChuoiBat, thuocKenhChuTuDo, tachBoSung, docTraLoi, docDuKienMoDau, docDuKienTuSoCa, cauTheoHopDong, hoiTruocBangGhepChuoi };
