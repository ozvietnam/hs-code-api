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

const PHIEN_BAN = 'noi-ghep-chuoi@5';
const TACH_BO_SUNG = ' | Bổ sung: ';
/** Số câu mỗi lượt ở kênh chữ tự do: một câu thì câu trả lời "có / không" của khách không thể bị gán nhầm câu. */
const SO_CAU_MOI_LUOT = 1;
/** Trần số lần bổ sung được dựng lại (tên hàng qua Cổng bị cắt ở 500 ký tự nên thực tế ít hơn). */
const TRAN_BO_SUNG = 6;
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
const DAI_GIA_TRI_TOI_DA = 300;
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

/**
 * Đọc câu trả lời cho MỘT câu hỏi đóng trong chữ khách. Trả { giaTri, trich } hoặc null khi không chắc.
 * Thứ tự: (1) đúng một nhãn lựa chọn xuất hiện nguyên trong chữ khách; (2) câu hai lựa chọn CO / KHONG và chữ khách mở đầu bằng
 * có / không; (3) lựa chọn dạng khoảng số (DUOI_x, TU_x, TU_x_DEN_DUOI_y) và chữ khách có đúng một số kèm đơn vị mm, cm, m.
 */
function docTraLoi(cau, chuKhach) {
  const goc = String(chuKhach == null ? '' : chuKhach).slice(0, DAI_CHU_TOI_DA);
  const s = chuan(goc);
  const lc = mang(cau && cau.luaChon);
  if (!s || lc.length < 2) return null;
  const khopNhan = lc.filter((o) => { const n = chuan(o.labelVi); return n.length >= 4 && s.includes(n); });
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

/** Chữ câu hỏi gửi khách: `noiDung` của câu, nối nhãn các lựa chọn của chính câu đó. */
const chuCauGui = (c) => `${String(c.noiDung).trim()} (${mang(c.luaChon).map((o) => String(o.labelVi || o.value)).filter(Boolean).join(' / ')})`;
/** Câu dài quá trần của kênh thì không hỏi (truyền cho bộ ghép chuỗi qua `locCauHoi`). `tran` chỉ đổi trong test. */
const locCauQuaDai = (tran = DAI_CAU_KENH) => (c) => (chuCauGui(c).length > tran ? 'QUA_DAI_CHO_KENH' : null);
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
  return laCauHoiSangNhomKhac(c, nguCanh && nguCanh.conSong) ? 'CAU_HOI_SANG_NHOM_KHAC' : null;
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
    const khoa = x.factKey.trim().slice(0, DAI_KHOA_TOI_DA); const giaTri = x.giaTri.trim().slice(0, DAI_GIA_TRI_TOI_DA);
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
  const chon = mang(cau.luaChon).find((o) => chuan(o.labelVi) === g || chuan(o.value) === g);
  const ma = chon ? String(chon.value) : (docTraLoi(cau, giaTri) || {}).giaTri;
  if (!ma || chuan(chu).length < 2) return { khoa: cau.khoa, giaTri: 'KHONG_RO' };
  return { khoa: cau.khoa, giaTri: ma, bangChung: { loai: 'LOI_KHACH', trich: String(chu).slice(0, 300) } };
}

/**
 * Bỏ khỏi câu hỏi của động cơ những câu khách ĐÃ được hỏi ở chặng ghép chuỗi (cùng chữ, động cơ chỉ nối thêm gợi ý nhánh ở cuối).
 * Chỉ bỏ câu hỏi, không đụng mã, không đụng trạng thái. Nếu bỏ xong không còn câu nào thì giữ nguyên như động cơ trả.
 */
function boCauDaHoi(than, cauDaHoi) {
  const da = mang(cauDaHoi).map(chuan).filter((x) => x.length >= 12);
  const qs = than && than.nextAction && Array.isArray(than.nextAction.questions) ? than.nextAction.questions : null;
  if (!da.length || !qs || !qs.length) return than;
  const giu = qs.filter((q) => { const t = chuan(q && (q.questionVi || q.question || '')); return !da.some((d) => t.startsWith(d)); });
  if (!giu.length || giu.length === qs.length) return than;
  return { ...than, nextAction: { ...than.nextAction, questions: giu } };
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

/** Khối tóm tắt gắn vào phản hồi: máy đã xét nhóm nào, loại nhóm nào bằng căn cứ gì, dừng ở đâu. */
function khoiTomTat(kq, soLuot) {
  const g = (kq.soCa && kq.soCa.ghepChuoi) || {};
  const uv = (kq.soCa && kq.soCa.ungVien) || {};
  return {
    phienBan: PHIEN_BAN, chang: g.chang || null, loiRa: (kq.loiRa && kq.loiRa.loai) || null, lyDo: (kq.loiRa && kq.loiRa.lyDo) || null,
    soLuotDaDung: soLuot, nhomDaXet: mang(g.docDau).slice(0, 40), nhomConLai: mang(uv.conSong).map(String).slice(0, 10),
    nhomDaLoai: mang(uv.biLoai).filter((b) => b && b.bac === 4).slice(0, 20).map((b) => ({ ma: String(b.ma), duKien: mang(b.duKien).map(String), trich: String(((mang(b.canCuCau)[0]) || {}).trich || '').slice(0, 200) })),
    ...(kq.loiRa && kq.loiRa.loai === 'CO_DIEU_KIEN' ? { dapAnDieuKien: mang(kq.loiRa.dapAnDieuKien).slice(0, 12), goiYTiepTheo: kq.loiRa.goiYTiepTheo || null } : {}),
    ...(g.loiBac4 ? { loiBac4: g.loiBac4 } : {}),
    ...(mang(g.cauBoQua).length ? { cauBoQua: mang(g.cauBoQua).slice(0, 10).map((x) => ({ khoa: String(x.khoa), lyDo: String(x.lyDo) })) } : {}),
  };
}

/**
 * Chạy bộ ghép chuỗi cho một lượt /api/classify của kênh chữ tự do.
 *   attrs : { tenHang, chatLieu, congDung }
 *   body.traLoiGhepChuoi : câu trả lời có khoá (xem docTraLoiCoKhoa). Câu đang hỏi có câu trả lời có khoá thì dùng nó; câu
 *           không có thì đọc lần bổ sung bằng chữ kế tiếp như trước. Hai cách dùng lẫn trong một cuộc hỏi được.
 * Trả null khi cờ tắt hoặc lượt gọi không thuộc kênh. Ngược lại trả { hoiNgay, than?, khoi }:
 *   hoiNgay = true  → `than` là thân phản hồi NEED_FACTS trả ngay, không gọi động cơ;
 *   hoiNgay = false → để động cơ chạy, gắn `khoi` vào phản hồi dưới tên `ghepChuoi`; `cauDaHoi` (nếu có) là chữ các câu đã hỏi
 *                     khách, để /api/classify bỏ câu trùng khỏi câu hỏi của động cơ (boCauDaHoi).
 * Lỗi bất kỳ: để động cơ chạy như cũ và ghi lỗi vào `khoi.loi`.
 */
async function hoiTruocBangGhepChuoi({ attrs, kenhGoi, body, debug = false, holdout = false, env = process.env, tuyChon = {} } = {}) {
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
    const cauDaHoi = []; // chữ đầy đủ của các câu đã hỏi, để động cơ không hỏi lại
    const coKhoa = docTraLoiCoKhoa(body && body.traLoiGhepChuoi);
    const hangCho = [...boSung];
    const dangHoiCua = (k) => (k.loiRa && k.loiRa.loai === 'DUNG_HOI' ? mang(k.loiRa.cauHoi).slice(0, SO_CAU_MOI_LUOT) : []);
    for (let buoc = 0; buoc < TRAN_BO_SUNG + TRAN_TRA_LOI_CO_KHOA; buoc += 1) {
      const dangHoi = dangHoiCua(kq);
      const c = dangHoi[0];
      if (c && coKhoa.has(c.khoa)) {
        // Câu trả lời có khoá cho đúng câu đang hỏi: không phải đoán khách trả lời câu nào.
        const tl = coKhoa.get(c.khoa); coKhoa.delete(c.khoa);
        const d = duKienTuTraLoiCoKhoa(c, tl);
        hoiDap.push({ cauHoi: [String(c.noiDung).trim().slice(0, 200)], traLoi: tl.chu || tl.giaTri });
        cauDaHoi.push(String(c.noiDung).trim());
        // Cổng gửi cả hai cách cho cùng một lượt (chữ làm dự phòng): bỏ lần bổ sung bằng chữ trùng nguyên văn, khỏi tính hai lần.
        if (tl.chu && hangCho.length && chuan(hangCho[0]) === chuan(tl.chu)) hangCho.shift();
        if (tl.chu && d.bangChung && !chiLaCauTraLoi(tl.chu, tl.giaTri)) {
          soCa = nhanTraLoi(kq.soCa, { loiKhach: tl.chu }); // lời khách có nội dung riêng: vào mô tả cho phễu đọc
          soCa = nhanTraLoi(soCa, { duKien: [d] });
        } else soCa = nhanTraLoi(kq.soCa, { ...(tl.chu ? { loiKhach: tl.chu } : {}), duKien: [d] });
        kq = await chayMotLuotGhepChuoi(soCa, tc);
        continue;
      }
      if (!hangCho.length) break;
      const chuBoSung = hangCho.shift();
      const doc = dangHoi.map((cau) => ({ c: cau, d: docTraLoi(cau, chuBoSung) }));
      const duKien = doc.map(({ c: cau, d }) => (d ? { khoa: cau.khoa, giaTri: d.giaTri, bangChung: { loai: 'LOI_KHACH', trich: d.trich } } : { khoa: cau.khoa, giaTri: 'KHONG_RO' }));
      hoiDap.push({ cauHoi: dangHoi.map((cau) => String(cau.noiDung).trim().slice(0, 200)), traLoi: chuBoSung });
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
    }
    // Câu trả lời có khoá không khớp câu nào đã hỏi (khoá lạ, hoặc câu đó không còn được hỏi): không dùng để loại nhóm, nhưng
    // vẫn đưa lời khách cho động cơ đọc và ghi lại khoá để người soát thấy.
    const khongKhop = [...coKhoa.entries()].map(([khoa, tl]) => ({ khoa, traLoi: tl.chu || tl.giaTri }));
    for (const x of khongKhop) hoiDap.push({ cauHoi: [], traLoi: x.traLoi });
    const khoi = { ...khoiTomTat(kq, hoiDap.length - khongKhop.length), ...(khongKhop.length ? { traLoiKhongKhop: khongKhop.map((x) => x.khoa).slice(0, TRAN_TRA_LOI_CO_KHOA) } : {}) };
    // Khi động cơ chạy tiếp, nó phải biết mỗi câu trả lời cộc ("có", "500 mm") là trả lời cho câu hỏi nào.
    const tenHangChoDongCo = hoiDap.length
      ? [goc, ...hoiDap.map((x) => (x.cauHoi.length ? `Hỏi: ${x.cauHoi.join(' ')} Trả lời: ${x.traLoi}` : `Bổ sung: ${x.traLoi}`))].join(' | ').slice(0, DAI_CHU_TOI_DA)
      : null;
    const cau = kq.loiRa && kq.loiRa.loai === 'DUNG_HOI' ? mang(kq.loiRa.cauHoi).slice(0, SO_CAU_MOI_LUOT).map(cauTheoHopDong) : [];
    if (!cau.length) return { hoiNgay: false, khoi, ...(tenHangChoDongCo ? { tenHangChoDongCo } : {}), ...(cauDaHoi.length ? { cauDaHoi } : {}) };
    return {
      hoiNgay: true, khoi,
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

module.exports = { PHIEN_BAN, SO_CAU_MOI_LUOT, DAI_CAU_KENH, KHUON_CAU_NHAN_DIEN, laCauNhanDien, laCauHoiSangNhomKhac, TRUONG_DUOC_PHEP, boCauDaHoi, docTraLoiCoKhoa, duKienTuTraLoiCoKhoa, ghepChuoiBat, thuocKenhChuTuDo, tachBoSung, docTraLoi, cauTheoHopDong, hoiTruocBangGhepChuoi };
