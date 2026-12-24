// lib/tri-thuc/cac-truong-hop.js — Vòng quay lại Bước 0 và bảng "các trường hợp có thể" của một mô tả hàng.
//
// Tất định, 0 lượt LLM, không gọi mạng. Hai việc (CEO giao 13/12/2026):
//   1. Tới bước chưa quyết được thì QUAY LẠI BƯỚC 0, đọc mô tả ban đầu theo một cách khác và tìm tiếp. Mỗi cách đọc
//      (nguyên văn đã làm sạch, tên khai, bản chất nêu sau dấu gạch, tên khác trong ngoặc, tên + công dụng, tên + vật liệu,
//      nơi nhận bộ phận) chạy lại phễu 7 kênh và cho một rổ nhóm 4 số.
//   2. GHI NHẬN mọi trường hợp (nhóm 4 số) mà các cách đọc đưa ra, THỐNG KÊ nhóm nào được nhiều cách đọc ủng hộ và ở hạng
//      cao, rồi trả danh sách đã xếp để cửa MCP đưa cho người đọc.
//
// Mô-đun KHÔNG quyết mã. Khi chưa có LLM, chưa có tiêu chí quyết nào an toàn (đo 13/12 trên 1.255 thông báo phân loại:
// quyết theo tên sai 41/90 ca), nên vòng luôn đi hết các cách đọc và trạng thái trả về luôn là CHUA_QUYET.
// Chỉ một thứ được phép gạch nhóm: vật liệu khách nói rõ trái hẳn lời văn tên nhóm (lib/tri-thuc/tu-chung-minh.js).
'use strict';

const { hieuHangBuoc0 } = require('./buoc-0-hieu-hang');
const { hopNhatUngVien4So } = require('./hop-nhat-ung-vien');
const { cuaVaoMoRong } = require('./thuc-the');
const { chu } = require('./ghim-toa-do');
const { tachBanChat, timBangChung, vatLieuNoiRo, traiVatLieu, noiNhanBoPhanCuaMayChu } = require('./tu-chung-minh');
const { soiTruc, duKienCuaHang } = require('./soi-truc');
const { danhSachNutBieu } = require('./bac-bieu');
const { hoSoChu, cauChamHoSo } = require('./ho-so-chu');
const { soiLuatChuong, canhBaoLuatChuong } = require('./bac-chuong-luat');
const { xoaKhuonMauHanhChinh } = require('./bo-khuon-mau');
const SO_NHOM_THEO_HO_SO = 40; // số nhóm đầu của hồ sơ chữ (xếp phẳng theo điểm nhóm) được giữ thêm
const SO_NHOM_HO_SO_THEO_CHUONG = 60; // số nhóm đầu của hồ sơ chữ khi điểm nhóm có tính điểm chương (chương trước, nhóm sau)
const SO_NHOM_DOC_TRUOC = 40; // độ dài thuTuDoc
const SO_NHOM_DOC_DAU_CO_TEN = 5; // số nhóm đầu thuTuDoc được kèm tên
const SO_VE_TOI_DA = 40; // số vế của mô tả được đọc riêng
const SO_CHUONG_MOI_VE = 2; // mỗi vế góp chừng này chương đầu theo hồ sơ chữ
const SO_NHOM_MOI_VE = 5; // mỗi vế góp chừng này nhóm đầu theo hồ sơ chữ (có tính điểm chương)
const MAU_XEN_THU_TU = ['HO_SO', 'HO_SO', 'PHEU']; // thuTuDoc: hai nhóm theo hồ sơ chữ rồi một nhóm theo phễu, lặp lại
const SO_CHUONG_THEO_HO_SO = 12; // số chương đầu của hồ sơ chữ đứng trước trong chuongGiu
const SO_CHUONG_HO_SO_LAY_CON_LAI = 5; // nhóm còn lại của chừng này chương đầu theo hồ sơ cũng được giữ
const SO_NHOM_XET_CAU_HOI = 5;

// ── Lưới giữ: "không lọt nhóm đúng" (CEO 13/12/2026) ────────────────────────────────────────────────────────────────────────────
// Bảng 20 nhóm xếp hạng (tầng 1) chỉ là phần ĐỌC TRƯỚC. Ba thứ dưới đây là lưới an toàn, chỉ có mã nên rất nhẹ:
//   nhomDaThay : mọi nhóm phễu đã thấy ở bất kỳ cách đọc nào mà không vào được tầng 1;
//   nhomConLai : nhóm "còn lại" của từng chương đã có mặt ở tầng 1 — nhóm mà tên luật tự nói là chỗ chứa hàng chưa được chi tiết
//                ở nơi khác ("Các chế phẩm thực phẩm chưa được chi tiết…", "Các sản phẩm khác bằng sắt hoặc thép"). Phễu so chữ
//                gần như không bao giờ tìm ra các nhóm này vì chúng được định nghĩa bằng cách loại trừ;
//   nhomTheoHoSo: 40 nhóm đầu theo "hồ sơ chữ" (lib/tri-thuc/ho-so-chu.js: chấm mô tả với toàn bộ chữ luật của từng nhóm) mà
//                các tầng trên chưa có. Đây là lớp hiểu mô tả theo chương và nhóm, độc lập với phễu;
//   chuongGiu  : 12 chương đầu theo hồ sơ chữ, rồi mọi chương phễu đã thấy, để bước sau mở cả chương khi cần.
// ── Lọc chương trước, nhóm sau (CEO 13/12/2026) ─────────────────────────────────────────────────────────────────────────────────
//   chuongBiBac: chương trong chuongGiu mà MỌI nhóm của chương đều bị bác bằng đúng hai phép bác đã kiểm (trái vật liệu, trái
//                trục). Chương có nhóm đang nằm trong lưới thì không bao giờ bị bác. Đo 13/12 trên 2.393 ca: 0 ca bác nhầm chương
//                đúng, nhưng chỉ 117 ca có chương bị bác — phép bác cứng theo chương AN TOÀN mà YẾU;
//   thuTuDoc   : thứ tự đọc 40 nhóm đầu của cả lưới. Sức mạnh thật của "chương trước, nhóm sau" nằm ở đây: điểm nhóm theo hồ sơ
//                chữ được nhân với điểm chương của nhóm đó (lib/tri-thuc/ho-so-chu.js#chamNhomTheoChuong), rồi xen với thứ tự phễu
//                theo mẫu hai nhóm hồ sơ, một nhóm phễu. Nhóm đứng đầu bảng phễu vì thế luôn nằm trong 3 nhóm đọc đầu.
//                Đo 13/12 (dựng thử, 2.393 ca): nhóm đúng đứng đầu 706 ca theo thứ tự phễu, 1.574 ca theo thuTuDoc; trong 10 nhóm
//                đầu 1.529 và 2.148 ca;
//   nhomTheoVe : ĐỌC TỪNG VẾ. Mô tả dài kiểu hồ sơ (thành phần, quy trình, thông số) làm vài chữ tên hàng bị lấn át khi chấm cả đoạn
//                (13/12: 13 ca không ra chương đúng thì khoảng một nửa thuộc loại này). Mô tả được cắt theo dấu câu, mỗi vế chấm hồ
//                sơ chữ riêng và góp 2 chương, 5 nhóm đầu. Dựng thử trên 2.393 ca: lưới giữ 2.332 -> 2.351 ca, không mất ca nào,
//                thêm khoảng 9 nhóm mỗi ca. Chấm theo các cách đọc sẵn có của Bước 0 (tên khai, bản chất...) chỉ thêm 10 ca và gần
//                như trùng với phần này nên không dùng;
//   nhomTheoHoSo nay gộp 60 nhóm đầu có tính điểm chương với 40 nhóm đầu xếp phẳng (dựng thử: lưới giữ thêm 32 ca, không mất ca nào).
// Đo 13/12 trên 1.197 ca thử sạch: tầng 1 giữ nhóm đúng 850 ca; thêm nhomDaThay 888; thêm nhomConLai cứu thêm 52 ca; chương đúng
// nằm trong chuongGiu 1.092 ca. Tìm sâu hơn (rổ 60 mỗi cách đọc) chỉ thêm 2 ca.
const KHUON_CON_LAI = /chưa được chi tiết|chưa được ghi|chưa chi tiết|ở nơi khác|ở các nhóm khác/;
const KHUON_KHAC_DAU_TEN = /^(?:các )?(?:sản phẩm|mặt hàng|loại|chế phẩm|máy|thiết bị)[^;]{0,40}\bkhác\b/;
let BANG_CON_LAI = null;
/** Nhóm "còn lại" của một chương, rút từ chữ tên nhóm của biểu thuế. Trả mảng mã 4 số (có thể rỗng). */
function nhomConLaiCuaChuong(chuong) {
  if (!BANG_CON_LAI) {
    BANG_CON_LAI = new Map();
    for (const nut of danhSachNutBieu()) {
      const m = /^bieu:(\d{4})$/.exec(String(nut));
      if (!m || m[1].startsWith('98')) continue;
      const ten = String(chu(nut) || '').normalize('NFC').toLowerCase();
      if (!KHUON_CON_LAI.test(ten) && !KHUON_KHAC_DAU_TEN.test(ten)) continue;
      const ch = m[1].slice(0, 2);
      if (!BANG_CON_LAI.has(ch)) BANG_CON_LAI.set(ch, []);
      BANG_CON_LAI.get(ch).push(m[1]);
    }
    for (const ds of BANG_CON_LAI.values()) ds.sort();
  }
  return BANG_CON_LAI.get(String(chuong).padStart(2, '0')) || [];
}
let BANG_NHOM_CHUONG = null;
/** Mọi nhóm 4 số của một chương theo biểu thuế (không tính Chương 98). */
function moiNhomCuaChuong(chuong) {
  if (!BANG_NHOM_CHUONG) {
    BANG_NHOM_CHUONG = new Map();
    for (const nut of danhSachNutBieu()) {
      const m = /^bieu:(\d{4})$/.exec(String(nut));
      if (!m || m[1].startsWith('98')) continue;
      const ch = m[1].slice(0, 2);
      if (!BANG_NHOM_CHUONG.has(ch)) BANG_NHOM_CHUONG.set(ch, []);
      BANG_NHOM_CHUONG.get(ch).push(m[1]);
    }
    for (const ds of BANG_NHOM_CHUONG.values()) ds.sort();
  }
  return BANG_NHOM_CHUONG.get(String(chuong).padStart(2, '0')) || [];
}

/** Cắt mô tả thành các vế theo dấu câu. Vế phải có ít nhất hai từ và sáu ký tự; không trùng; tối đa SO_VE_TOI_DA vế. */
function tachVe(moTa) {
  const ra = [];
  for (const v of String(moTa || '').normalize('NFC').slice(0, 2000).split(/[.;:()[\]—–,|]|\s-\s/)) {
    const s = v.replace(/\s+/g, ' ').trim().toLowerCase();
    if (s.length >= 6 && s.includes(' ') && !ra.includes(s)) ra.push(s);
    if (ra.length >= SO_VE_TOI_DA) break;
  }
  return ra;
}

const TRAN_KICH_THUOC = 8 * 1024;
const CO_DU_PHONG_KICH_THUOC = 24;
const SO_CACH_DOC_TOI_DA = 8;
const HANG_SO_GOP = 5; // điểm một nhóm trong một cách đọc = 1 / (HANG_SO_GOP + hạng), hạng tính từ 0
const DAI_CAU_TIM = 120;
const SO_GIU_CHAC = 10; // số nhóm đầu của cách đọc thứ nhất luôn được giữ trong danh sách trả về
const SO_GIU_MOI_CACH_DOC = 2; // số nhóm đầu (chưa bị bác) của mỗi cách đọc phụ được ưu tiên giữ chỗ
const SO_CAU_THUC_THE_TOI_DA = 4; // tối đa số cụm câu tìm đưa qua kho thực thể
const DAI_CAU_THUC_THE_PHU = 80; // bỏ câu phụ quá dài để tránh tra nhiễu cả đoạn văn
const SO_NHOM_THUC_THE_MOI_TOI_DA = 8; // trần nhóm mới đưa từ kho thực thể vào hồ sơ
const TRAN_DAU_CU_THE = 4; // bằng chứng DAU trỏ quá nhiều nhóm (từ chung như "dụng cụ", "máy") được giảm thưởng theo tỷ lệ nghịch
const SO_GIU_DAU_TOI_DA = 3; // trần số nhóm DAU được giữ chỗ riêng trong giuChacPhu để từ chung không chiếm hết chỗ các cách đọc khác
const DIEM_THUONG_TEN_MANH = 0.22;
const DIEM_THUONG_TEN_DAU = 0.14;
const HUONG_DAN_GON = 'CHUA_QUYET: xét truongHop rồi lưới nhomDaThay, nhomConLai, nhomTheoHoSo, nhomTheoVe, chuongGiu theo thuTuDoc; gọi trang=2 để xem tiếp.';

const gon = (s, soTu = 12) => String(s || '').split(/[,(;]/)[0].trim().split(/\s+/).slice(0, soTu).join(' ').toLowerCase();

/**
 * Các cách đọc một mô tả hàng. Mỗi cách đọc là một câu tìm khác nhau rút từ CHÍNH mô tả ban đầu, không thêm chữ nào ngoài mô tả.
 * Trả [{ ten, cauTim }], không trùng câu, tối đa SO_CACH_DOC_TOI_DA (hoặc +2 vế đuôi khi bật cauTimDai='tach-ve').
 */
function cacCachDoc(moTa, opts = {}) {
  const boKhuonMau = Boolean(opts && opts.boKhuonMau);
  const cauTimDai = opts ? opts.cauTimDai : false;
  const cheDoDai = (cauTimDai === 'mo-rong' || cauTimDai === true)
    ? 'mo-rong'
    : (typeof cauTimDai === 'number' && cauTimDai > DAI_CAU_TIM
        ? 'mo-rong'
        : (cauTimDai === 'tach-ve' ? 'tach-ve' : null));
  const daiCau = cheDoDai === 'mo-rong'
    ? (typeof cauTimDai === 'number' && cauTimDai > DAI_CAU_TIM ? Math.floor(cauTimDai) : 240)
    : DAI_CAU_TIM;
  const tTho = String(moTa || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const T = (boKhuonMau ? xoaKhuonMauHanhChinh(tTho) : tTho).slice(0, 2000);
  const ra = [];
  const them = (ten, q, tran = SO_CACH_DOC_TOI_DA) => {
    const cau = String(q || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, daiCau);
    if (cau.length >= 3 && ra.length < tran && !ra.some((x) => x.cauTim === cau)) ra.push({ ten, cauTim: cau });
  };
  if (!T) return ra;

  const doc = (boTuDien) => { try { return hieuHangBuoc0({ moTaKhach: T, boTuDien }) || {}; } catch { return {}; } };
  // Câu của từ điển chỉ là một cách đọc thêm (TU_DIEN, cuối hàm); lời khách đọc y như khi từ điển không khớp.
  const b0 = doc(false);
  const khop = b0.khopTuDienBuoc0;
  them('NGUYEN_VAN', (khop ? doc(true) : b0).cauTruyVanCuaA || T);

  const banChat = tachBanChat(T);
  if (banChat.tenChinh) them('TEN_KHAI', banChat.tenChinh);

  const o = T.split(' / ');
  const baO = o.length === 3;
  if (!baO) {
    // Bản chất nêu sau dấu gạch dài, gạch có cách hai bên, hoặc dấu hai chấm: "Sáp thực vật — este của các axit béo với glycerol".
    const sau = T.split(/\s[—–]\s|\s-\s|:\s/).slice(1).join(' ; ');
    if (sau) them('BAN_CHAT', gon(sau.replace(/^(?:sản phẩm|mẫu|hàng hóa|mặt hàng)?\s*(?:yêu cầu phân tích\s*)?(?:là|có thành phần chính là|đi từ)?\s*/iu, '')));
  }
  const ngoac = (T.slice(0, 260).match(/\(([^)]{3,80})\)/) || [])[1];
  if (ngoac) for (const p of ngoac.split(/[,/]/).slice(0, 2)) them('TEN_KHAC', gon(p, 6));

  const congDung = baO && !/^none$/iu.test(o[2].trim()) ? o[2] : ((T.match(/dùng (?:để|làm|cho|trong)\s+([^,;.()]{3,60})/iu) || [])[1] || '');
  if (congDung && banChat.tenChinh) them('CONG_DUNG', `${banChat.tenChinh} ${gon(congDung, 8)}`);

  const vatLieu = baO && !/^none$/iu.test(o[1].trim()) ? o[1] : ((T.match(/(?:bằng|làm từ|chất liệu)\s+([^,;.()]{2,40})/iu) || [])[1] || '');
  if (vatLieu && banChat.tenChinh) them('VAT_LIEU', `${banChat.tenChinh} bằng ${gon(vatLieu, 5)}`);

  // Đứng sau mọi cách đọc lời khách: câu trùng nhau thì là câu của khách. Cả tên trùng nguyên một cụm, hoặc tên tiếng Trung, thì câu của từ
  // điển là bản dịch lời khách; còn khớp một cụm NẰM TRONG tên ("khăn lau giày da" có cụm "giày da") thì chỉ đáng thêm nhóm để xét.
  if (khop) {
    them('TU_DIEN', b0.cauTruyVanCuaA);
    const td = ra.find((x) => x.ten === 'TU_DIEN');
    if (td) td.laBanDich = /\p{Script=Han}/u.test(T) || khop.cumKhop.toLowerCase() === b0.chuoiDaRua.toLowerCase();
  }

  if (cheDoDai === 'tach-ve' && T.length > DAI_CAU_TIM) {
    const dau120 = (ra[0] && ra[0].cauTim) || T.toLowerCase().slice(0, DAI_CAU_TIM);
    let daThemVe = 0;
    const tranMoRong = SO_CACH_DOC_TOI_DA + 2;
    for (const ve of tachVe(T)) {
      if (daThemVe >= 2) break;
      if (dau120.includes(ve)) continue;
      const truocLen = ra.length;
      them('VE_DUOI', ve, tranMoRong);
      if (ra.length > truocLen) daThemVe += 1;
    }
  }
  return ra;
}

async function timRoMacDinh(cauTim, { gioiHanNhom, boKenh, boKhuonMau = false }) {
  const r = await hopNhatUngVien4So({ truyVan: cauTim, gioiHanNhom, boKenh, boKhuonMau });
  return ((r && r.ungVien4So) || []).map((u) => String(typeof u === 'string' ? u : u && u.ma4)).filter((m) => /^\d{4}$/.test(m));
}

/**
 * Chạy vòng quay lại Bước 0 và lập bảng các trường hợp.
 * @param {string} moTa mô tả ban đầu của khách
 * @param {object} [opts] { soTraVe = 20, gioiHanNhom = 20, trang = 1, boKenh = [], boKhuonMau = false, khongBacDaGiaTri = false, cauTimDai = false, timRo, timThucThe }
 * @returns {Promise<object>} xem cuối tệp
 */
async function lapCacTruongHop(moTa, opts = {}) {
  const soTraVe = Math.max(1, Math.min(Number(opts.soTraVe) || 20, 20));
  const gioiHanNhom = Number(opts.gioiHanNhom) || 20;
  const trang = Math.max(1, Math.floor(Number(opts.trang) || 1));
  const boKenh = Array.isArray(opts.boKenh) ? opts.boKenh : [];
  const boKhuonMau = Boolean(opts.boKhuonMau);
  const khongBacDaGiaTri = Boolean(opts.khongBacDaGiaTri);
  const cauTimDai = opts.cauTimDai || false;
  const soiOpts = khongBacDaGiaTri ? { khongBacDaGiaTri: true } : undefined;
  const chaySoiTruc = (uv, vanBan) => (soiOpts ? soiTruc(uv, vanBan, soiOpts) : soiTruc(uv, vanBan));
  const timRo = typeof opts.timRo === 'function' ? opts.timRo : (q) => timRoMacDinh(q, { gioiHanNhom, boKenh, boKhuonMau });
  const timThucThe = typeof opts.timThucThe === 'function' ? opts.timThucThe : cuaVaoMoRong;
  const T = String(moTa || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const tTruyVan = boKhuonMau ? xoaKhuonMauHanhChinh(T) : T;

  const dsDoc = cacCachDoc(T, { boKhuonMau, cauTimDai });
  const hoSo = new Map(); // ma4 -> { diem, thay: [{ cachDoc, hang }] }
  const vong = [];
  const ghi = (ten, ds) => {
    const moi = [];
    ds.forEach((m, i) => {
      if (!hoSo.has(m)) { hoSo.set(m, { diem: 0, diemKhach: 0, thay: [] }); moi.push(m); }
      const h = hoSo.get(m);
      if (h.thay.some((x) => x.cachDoc === ten)) return;
      h.diem += 1 / (HANG_SO_GOP + i);
      if (ten !== 'TU_DIEN' && !(ten === 'THUC_THE' && bcTen.theoNhom.get(m)?.khach === null)) h.diemKhach += 1 / (HANG_SO_GOP + i);
      h.thay.push({ cachDoc: ten, hang: i + 1 });
    });
    return moi;
  };

  // Vòng quay lại Bước 0. Sau mỗi cách đọc, xét trạng thái: chưa có tiêu chí quyết an toàn khi không có LLM, nên trạng thái
  // luôn là "chưa quyết được" và vòng quay lại Bước 0 lấy cách đọc kế tiếp, cho tới khi hết cách đọc.
  for (let i = 0; i < dsDoc.length; i += 1) {
    const d = dsDoc[i];
    let ds = [];
    let loi = null;
    try { ds = [...new Set(await timRo(d.cauTim))]; } catch (e) { loi = String((e && e.message) || e).slice(0, 120); }
    const moi = ghi(d.ten, ds);
    vong.push({ thuTu: i + 1, cachDoc: d.ten, cauTim: d.cauTim, soNhom: ds.length, nhomMoi: moi, ...(loi ? { loi } : {}), sauVong: 'CHUA_QUYET_QUAY_LAI_BUOC_0' });
  }

  // Hàng nói rõ là bộ phận của một máy: nơi nhận bộ phận theo lời văn Biểu thuế là một cách đọc nữa.
  const banChat = tachBanChat(tTruyVan);
  // Cầu nối kho thực thể đa cách đọc (#2990): tra tối đa 4 cụm ngắn phân biệt từ tên chính, tên khai, bản chất, tên khác, nguyên văn.
  const cauTimBc = [];
  const nguonBc = [
    banChat.tenChinh,
    ...['TEN_KHAI', 'BAN_CHAT', 'TEN_KHAC', 'NGUYEN_VAN', 'TU_DIEN'].flatMap((tenDoc) => (
      dsDoc.filter((d) => d.ten === tenDoc).map((d) => d.cauTim)
    )),
  ];
  for (const q of nguonBc) {
    const s = String(q || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (s.length < 2 || cauTimBc.includes(s)) continue;
    if (cauTimBc.length > 0 && s.length > DAI_CAU_THUC_THE_PHU) continue;
    cauTimBc.push(s);
    if (cauTimBc.length >= SO_CAU_THUC_THE_TOI_DA) break;
  }
  const docTuDien = dsDoc.find((d) => d.ten === 'TU_DIEN');
  const chiThem = Boolean(docTuDien) && !docTuDien.laBanDich;
  const bcTen = { du: cauTimBc.length > 0, theoNhom: new Map() };
  for (const cau of cauTimBc) {
    try {
      const kqBc = await timBangChung(cau, timThucThe);
      if (!kqBc.du) bcTen.du = false;
      const soNhomCungCau = kqBc.theoNhom.size;
      for (const [m4, b] of kqBc.theoNhom) {
        const cu = bcTen.theoNhom.get(m4);
        const ung = { ...b, soNhomCungCau, ...(cau === docTuDien?.cauTim ? { khach: cu || null } : {}) }; // khach: bằng chứng đã có từ lời khách, vì câu của từ điển hỏi sau cùng
        const hon = !cu
          || (ung.hang === 'MANH' && cu.hang !== 'MANH')
          || (ung.hang === cu.hang && (ung.soNhomCungCau < cu.soNhomCungCau || (ung.soNhomCungCau === cu.soNhomCungCau && ung.sau > cu.sau)));
        if (hon) bcTen.theoNhom.set(m4, ung);
      }
    } catch { /* bỏ câu lỗi */ }
  }
  // Nhóm do kho thực thể trỏ thẳng mà phễu bị cắt rổ chưa kịp đưa vào: ghi thành một vòng THUC_THE (tối đa 8 nhóm mới).
  // Bỏ nhóm DAU quá rộng (> TRAN_DAU_CU_THE nhóm trong cùng câu tìm) để từ chung không bơm nhiễu vào bảng.
  const dsThucTheMoi = [...bcTen.theoNhom.entries()]
    .filter(([ma4, b]) => !ma4.startsWith('98') && !hoSo.has(ma4) && chu(`bieu:${ma4}`) != null && (b.hang === 'MANH' || b.soNhomCungCau <= TRAN_DAU_CU_THE))
    .sort((a, b) => {
      const ha = a[1].hang === 'MANH' ? 0 : 1;
      const hb = b[1].hang === 'MANH' ? 0 : 1;
      return (ha - hb) || (b[1].sau - a[1].sau) || a[0].localeCompare(b[0]);
    })
    .slice(0, SO_NHOM_THUC_THE_MOI_TOI_DA)
    .map(([ma4]) => ma4);
  if (dsThucTheMoi.length) {
    const moi = ghi('THUC_THE', dsThucTheMoi);
    vong.push({ thuTu: vong.length + 1, cachDoc: 'THUC_THE', cauTim: cauTimBc[0] || '', soNhom: dsThucTheMoi.length, nhomMoi: moi, sauVong: 'CHUA_QUYET_QUAY_LAI_BUOC_0' });
  }
  const trichBoPhan = new Map();
  if (banChat.laBoPhan && banChat.mayChu) {
    let cuaMayChu = { theoNhom: new Map() };
    try { cuaMayChu = await timBangChung(banChat.mayChu, timThucThe); } catch { /* giữ rỗng */ }
    const noi = [];
    for (const [nhomMayChu] of cuaMayChu.theoNhom) {
      for (const x of noiNhanBoPhanCuaMayChu(nhomMayChu)) {
        if (chu(`bieu:${x.ma4}`) == null || noi.includes(x.ma4)) continue;
        noi.push(x.ma4);
        trichBoPhan.set(x.ma4, { nut: x.nut, trich: x.trich, nhomMayChu });
      }
    }
    if (noi.length) {
      const moi = ghi('BO_PHAN', noi);
      vong.push({ thuTu: vong.length + 1, cachDoc: 'BO_PHAN', cauTim: banChat.mayChu, soNhom: noi.length, nhomMoi: moi, sauVong: 'CHUA_QUYET_QUAY_LAI_BUOC_0' });
    }
  }

  // Thống kê và xếp hạng. Nhóm trái vật liệu khách nói rõ được tách riêng, kèm trích lời văn tên nhóm.
  const hoHang = vatLieuNoiRo(T);
  const biBac = [];
  const xep = [];
  // Soi trục (#2989): quay lại mô tả tìm trạng thái và thông số mà tên nhóm dùng để tách nhau (cán nóng hay nguội, đã mạ hay
  // chưa, dệt thoi hay dệt kim, chiều rộng, định lượng). Nhóm trái dữ kiện khách ghi rõ bị bác, kèm trích tên nhóm.
  const tenDayDu = (ma4) => chu(`bieu:${ma4}`);
  let trucBac = new Map();
  try { trucBac = new Map(chaySoiTruc([...hoSo.keys()].map((ma4) => ({ ma4, ten: tenDayDu(ma4) })).filter((u) => u.ten != null), T).biBac.map((x) => [x.ma4, x])); } catch { /* giữ rỗng */ }
  for (const [ma4, h] of hoSo) {
    const ten = chu(`bieu:${ma4}`);
    if (ten == null) continue;
    const trai = traiVatLieu(ma4, hoHang);
    if (trai) { biBac.push({ ma4, ten: String(ten).slice(0, 120), lyDo: `Vật liệu của hàng (${[...hoHang].join(', ')}) trái với vật liệu tên nhóm yêu cầu.`, cau: `bieu:${ma4}` }); continue; }
    const tr = trucBac.get(ma4);
    if (tr) { biBac.push({ ma4, ten: String(ten).slice(0, 120), lyDo: `Trái trục ${tr.truc}: ${tr.lyDo}.`, cau: `bieu:${ma4}`, truc: tr.truc }); continue; }
    const bc = bcTen.theoNhom.get(ma4);
    const bp = trichBoPhan.get(ma4);
    const coTuPheu = h.thay.some((t) => t.cachDoc !== 'THUC_THE');
    // Chỉ cộng thưởng bằng chứng tên khi có ít nhất một cách đọc phễu/bộ phận cùng tìm ra (tránh cộng đôi điểm của vòng THUC_THE);
    // bằng chứng DAU trỏ quá rộng (> TRAN_DAU_CU_THE nhóm cùng câu) được giảm thưởng tỷ lệ nghịch để tránh lấn nhóm phễu.
    const thuong = (x) => {
      if (!x || !coTuPheu) return 0;
      if (x.hang === 'MANH') return DIEM_THUONG_TEN_MANH;
      return x.soNhomCungCau <= TRAN_DAU_CU_THE ? DIEM_THUONG_TEN_DAU : (DIEM_THUONG_TEN_DAU * TRAN_DAU_CU_THE) / x.soNhomCungCau;
    };
    const thuongTen = thuong(bc);
    if (h.diemKhach) h.diemKhach += thuong(bc?.khach === undefined ? bc : bc.khach);
    xep.push({
      ma4,
      ten: String(ten).slice(0, 120),
      diem: Math.round((h.diem + thuongTen) * 1000) / 1000,
      soCachDoc: h.thay.length,
      thay: h.thay,
      hangTotNhat: Math.min(...h.thay.map((x) => x.hang)),
      ...(bc ? { bangChungTen: { hang: bc.hang, nut: bc.nut, cau: bc.cau } } : {}),
      ...(bp ? { noiNhanBoPhan: { nut: bp.nut, nhomMayChu: bp.nhomMayChu, trich: String(bp.trich).slice(0, 120) } } : {}),
    });
  }
  const theoDiem = (a, b) => (b.diem - a.diem) || (b.soCachDoc - a.soCachDoc) || (a.hangTotNhat - b.hangTotNhat) || a.ma4.localeCompare(b.ma4);
  xep.sort(theoDiem);
  // SO_NHOM_XET_CAU_HOI dòng đầu xếp theo lời khách; nhóm do từ điển đẩy lên đứng ngay sau, không chiếm chỗ (#3322).
  if (chiThem) {
    const khach = (x) => hoSo.get(x.ma4).diemKhach;
    const dau = xep.filter(khach).sort((a, b) => khach(b) - khach(a)).slice(0, SO_NHOM_XET_CAU_HOI);
    xep.splice(0, xep.length, ...new Set([...dau, ...xep]));
  }

  // KHÔNG LÀM MẤT CÁI ĐÃ CÓ: 10 nhóm đầu của cách đọc thứ nhất (đúng thứ luồng hiện nay trả) luôn có mặt trong trang 1,
  // đồng thời giữ chỗ cho nhóm có bằng chứng tên và 2 nhóm đầu (chưa bị bác) của mỗi cách đọc phụ (#2990).
  const xepIndex = new Map(xep.map((x, idx) => [x.ma4, idx]));
  const giuChacNguyenVan = new Set(xep.filter((x) => x.thay.some((t) => t.cachDoc === 'NGUYEN_VAN' && t.hang <= SO_GIU_CHAC)).map((x) => x.ma4));
  const hanPhu = Math.max(0, soTraVe - giuChacNguyenVan.size);
  const giuChacPhu = new Set();
  const themPhu = (ma4) => {
    if (giuChacPhu.size >= hanPhu) return false;
    if (giuChacNguyenVan.has(ma4) || giuChacPhu.has(ma4)) return false;
    giuChacPhu.add(ma4);
    return true;
  };
  // (a) Ưu tiên bằng chứng tên: mọi nhóm MANH, rồi tối đa SO_GIU_DAU_TOI_DA nhóm DAU có xác nhận phễu (giữ thứ tự xep).
  for (const x of xep) {
    if (giuChacPhu.size >= hanPhu) break;
    const bc = bcTen.theoNhom.get(x.ma4);
    if (bc && bc.hang === 'MANH') themPhu(x.ma4);
  }
  let daGiuDau = 0;
  for (const x of xep) {
    if (giuChacPhu.size >= hanPhu || daGiuDau >= SO_GIU_DAU_TOI_DA) break;
    const bc = bcTen.theoNhom.get(x.ma4);
    if (!bc || bc.hang !== 'DAU' || !x.thay.some((t) => t.cachDoc !== 'THUC_THE')) continue;
    if (themPhu(x.ma4)) daGiuDau += 1;
  }
  const cacDocPhu = [];
  for (const v of vong) if (v.cachDoc !== 'NGUYEN_VAN' && !cacDocPhu.includes(v.cachDoc)) cacDocPhu.push(v.cachDoc);
  const theoCachDocPhu = cacDocPhu.map((tenDoc) => (
    xep
      .map((x) => {
        const t = x.thay.find((y) => y.cachDoc === tenDoc);
        return t ? { ma4: x.ma4, hang: t.hang, idx: xepIndex.get(x.ma4) } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.hang - b.hang) || (a.idx - b.idx))
  ));
  // (b) Tối đa SO_GIU_MOI_CACH_DOC nhóm đứng đầu (chưa bị bác) của mỗi cách đọc phụ, duyệt vòng tròn theo hạng 1 rồi hạng 2.
  for (let k = 0; k < SO_GIU_MOI_CACH_DOC && giuChacPhu.size < hanPhu; k += 1) {
    for (const ds of theoCachDocPhu) {
      if (giuChacPhu.size >= hanPhu) break;
      if (ds[k]) themPhu(ds[k].ma4);
    }
  }
  const giuChac = new Set([...giuChacNguyenVan, ...giuChacPhu]);
  const chonTraVe = (n) => {
    const dau = xep.slice(0, n);
    const thieu = xep.slice(n).filter((x) => giuChac.has(x.ma4));
    for (const x of thieu) {
      let i = dau.length - 1;
      while (i >= 0 && giuChac.has(dau[i].ma4)) i -= 1;
      if (i < 0) break;
      dau.splice(i, 1);
      dau.push(x);
    }
    return dau.sort((a, b) => xepIndex.get(a.ma4) - xepIndex.get(b.ma4));
  };

  const trang1 = chonTraVe(soTraVe);
  const tang1 = new Set(trang1.map((x) => x.ma4));
  const xepConLai = xep.filter((x) => !tang1.has(x.ma4));
  const tongTrang = Math.max(1, 1 + Math.ceil(xepConLai.length / soTraVe));
  const tuTrang = trang >= 2 ? (trang - 2) * soTraVe : 0;
  const truongHopTrang = trang === 1 ? trang1 : xepConLai.slice(tuTrang, tuTrang + soTraVe);
  const nhomDaThayTrang = trang === 1
    ? xepConLai.map((x) => x.ma4)
    : xepConLai.slice(tuTrang + truongHopTrang.length).map((x) => x.ma4);

  const ra = {
    cheDo: 'truong_hop',
    trangThai: 'CHUA_QUYET',
    moTa: T.slice(0, 200),
    banChat: { tenChinh: banChat.tenChinh, laBoPhan: banChat.laBoPhan, mayChu: banChat.mayChu, vatLieuNoiRo: [...hoHang] },
    vong,
    truongHop: truongHopTrang,
    biBac,
    cauHoiTruc: [],
    canhBaoChuong: [],
    thongKe: {
      soCachDoc: vong.length,
      soNhomDaThay: hoSo.size,
      soNhomTraVe: truongHopTrang.length,
      soNhomBiBac: biBac.length,
      soCanhBaoChuong: 0,
      trang,
      tongTrang,
      conTrangSau: trang < tongTrang,
    },
    huongDan: 'Danh sách nhóm 4 số đã xếp theo số cách đọc mô tả cùng tìm ra và hạng trong từng cách đọc. CHƯA quyết mã: người đọc chọn theo Quy tắc 1 bằng gói luật từng nhóm (goi_bac), kiểm bằng kiem_vet. bangChungTen là câu luật gọi đúng tên hàng, chỉ để tham khảo. biBac là nhóm trái vật liệu hoặc trái trục khách nói rõ. KHÔNG ĐƯỢC BỎ SÓT: truongHop chỉ là phần đọc trước; nhomDaThay (nhóm phễu đã thấy mà chưa vào bảng), nhomConLai (nhóm "chưa được chi tiết ở nơi khác" của các chương có mặt), nhomTheoHoSo (nhóm có chữ luật gần mô tả nhất), nhomTheoVe (nhóm có chữ luật gần từng vế của mô tả) và chuongGiu (chương cần giữ, xếp theo độ gần) là lưới giữ; khi không nhóm nào trong bảng khớp thì xét tiếp theo thứ tự đó hoặc gọi trang=2 để xem tiếp. THỨ TỰ ĐỌC: thuTuDoc là 40 nhóm nên đọc trước của cả lưới (hai nhóm theo hồ sơ chữ có tính điểm chương, rồi một nhóm theo phễu, lặp lại); nhomDocDau kèm tên 5 nhóm đầu. chuongBiBac là chương mà mọi nhóm đều trái vật liệu hoặc trái trục khách nói rõ.',
  };
  // Lưới giữ (xem đầu tệp). Không cắt sớm truongHop trước khi rút gọn các trường phụ ở cuối hàm (#2990).
  const daBac = new Set(biBac.map((x) => x.ma4));
  const diemChuong = new Map();
  for (const [ma4, h] of hoSo) { const c = ma4.slice(0, 2); const o = diemChuong.get(c) || { diem: 0, soNhom: 0 }; o.diem += h.diem; o.soNhom += 1; diemChuong.set(c, o); }
  ra.nhomDaThay = nhomDaThayTrang;
  ra.nhomConLai = [];
  ra.chuongGiu = [...diemChuong.entries()].map(([ma2, o]) => ({ ma2, diem: Math.round(o.diem * 1000) / 1000, soNhom: o.soNhom })).sort((a, b) => (b.diem - a.diem) || (a.ma2 < b.ma2 ? -1 : 1));
  const qua = () => Buffer.byteLength(JSON.stringify(ra)) + CO_DU_PHONG_KICH_THUOC > TRAN_KICH_THUOC;
  const lyDoGon = (x) => (x.truc ? `TRAI_TRUC:${x.truc}` : 'TRAI_VAT_LIEU');
  // Nhóm "còn lại" của các chương có mặt ở trang 1 (tránh trùng mọi nhóm phễu đã thấy ở cả trang 1 lẫn các trang sau).
  const ma4PheuToanBo = [...trang1.map((x) => x.ma4), ...xepConLai.map((x) => x.ma4)];
  const daCo = new Set(ma4PheuToanBo);
  const chuongTang1 = [...new Set(trang1.map((x) => x.ma4.slice(0, 2)))];
  let ungVienConLai = [];
  for (const c of chuongTang1) for (const m of nhomConLaiCuaChuong(c)) if (!daCo.has(m) && !daBac.has(m)) ungVienConLai.push(m);
  if (ungVienConLai.length) {
    // Nhóm còn lại cũng qua đúng hai phép bác như nhóm khác (trái vật liệu, trái trục); bị bác thì ghi vào biBac, không giấu.
    let bacTruc = new Map();
    try { bacTruc = new Map(chaySoiTruc(ungVienConLai.map((m) => ({ ma4: m, ten: tenDayDu(m) })).filter((u) => u.ten != null), T).biBac.map((x) => [x.ma4, x])); } catch { /* giữ rỗng */ }
    const giu = [];
    for (const m of ungVienConLai) {
      const ten = tenDayDu(m);
      if (ten == null) continue;
      const tr = bacTruc.get(m);
      if (traiVatLieu(m, hoHang)) biBac.push({ ma4: m, lyDo: `Vật liệu của hàng (${[...hoHang].join(', ')}) trái với vật liệu tên nhóm yêu cầu.`, cau: `bieu:${m}`, tu: 'NHOM_CON_LAI' });
      else if (tr) biBac.push({ ma4: m, lyDo: `Trái trục ${tr.truc}: ${tr.lyDo}.`, cau: `bieu:${m}`, truc: tr.truc, tu: 'NHOM_CON_LAI' });
      else giu.push(m);
    }
    ungVienConLai = giu;
  }
  ra.nhomConLai = ungVienConLai;
  // Hồ sơ chữ: chấm mô tả với toàn bộ chữ luật của từng chương và từng nhóm (lớp hiểu mô tả theo chương).
  ra.nhomTheoHoSo = [];
  let thuTuHoSo = [];
  // Câu của từ điển là bản dịch lời khách thì đi CÙNG phần chữ còn đọc được của lời khách, không thay nó.
  const cauDoc = (ten) => (dsDoc.find((d) => d.ten === ten) || {}).cauTim || '';
  const themTuDien = chiThem ? '' : cauDoc('TU_DIEN');
  const cauHs = `${themTuDien} ${cauChamHoSo(tTruyVan, cauDoc('NGUYEN_VAN'))}`.trim();
  try {
    const hs = boKhuonMau ? hoSoChu({ boKhuonMau: true }) : hoSoChu();
    const chuongHs = hs.chamChuong(cauHs, SO_CHUONG_THEO_HO_SO);
    const daGiu = new Set([...ma4PheuToanBo, ...ra.nhomConLai]);
    let them = [];
    // Chương trước, nhóm sau: 60 nhóm đầu khi điểm nhóm có tính điểm chương, rồi 40 nhóm đầu xếp phẳng (gộp để không mất ca nào).
    thuTuHoSo = hs.chamNhomTheoChuong(cauHs, 5000).map((x) => x.ma4);
    for (const m of [...thuTuHoSo.slice(0, SO_NHOM_HO_SO_THEO_CHUONG), ...hs.chamNhom(cauHs, SO_NHOM_THEO_HO_SO).map((x) => x.ma4)]) if (!daGiu.has(m) && !them.includes(m) && !biBac.some((b) => b.ma4 === m)) them.push(m);
    // nhóm còn lại của các chương đứng đầu theo hồ sơ (phễu có thể chưa hề thấy chương đó)
    for (const c of chuongHs.slice(0, SO_CHUONG_HO_SO_LAY_CON_LAI)) for (const m of nhomConLaiCuaChuong(c.ma2)) if (!daGiu.has(m) && !them.includes(m) && !biBac.some((b) => b.ma4 === m)) them.push(m);
    if (them.length) {
      let bacTruc = new Map();
      try { bacTruc = new Map(chaySoiTruc(them.map((m) => ({ ma4: m, ten: tenDayDu(m) })).filter((u) => u.ten != null), T).biBac.map((x) => [x.ma4, x])); } catch { /* giữ rỗng */ }
      const giu = [];
      for (const m of them) {
        if (tenDayDu(m) == null) continue;
        const tr = bacTruc.get(m);
        if (traiVatLieu(m, hoHang)) biBac.push({ ma4: m, lyDo: `Vật liệu của hàng (${[...hoHang].join(', ')}) trái với vật liệu tên nhóm yêu cầu.`, cau: `bieu:${m}`, tu: 'HO_SO' });
        else if (tr) biBac.push({ ma4: m, lyDo: `Trái trục ${tr.truc}: ${tr.lyDo}.`, cau: `bieu:${m}`, truc: tr.truc, tu: 'HO_SO' });
        else giu.push(m);
      }
      them = giu;
    }
    ra.nhomTheoHoSo = them;
    // chuongGiu: chương theo hồ sơ đứng trước (đo 13/12: hồ sơ xếp chương đúng tốt hơn phễu), rồi tới chương chỉ phễu thấy.
    const cuaPheu = new Map(ra.chuongGiu.map((c) => [c.ma2, c]));
    const dau = chuongHs.map((c) => ({ ma2: c.ma2, diemHoSo: c.diem, ...(cuaPheu.has(c.ma2) ? { diem: cuaPheu.get(c.ma2).diem, soNhom: cuaPheu.get(c.ma2).soNhom } : {}) }));
    const daCoChuong = new Set(dau.map((c) => c.ma2));
    ra.chuongGiu = [...dau, ...ra.chuongGiu.filter((c) => !daCoChuong.has(c.ma2))];
  } catch { /* hồ sơ chữ hỏng thì lưới còn ba tầng kia */ }
  // Đọc từng vế: mỗi vế của mô tả chấm hồ sơ chữ riêng (xem đầu tệp). Nhóm mới cũng qua đúng hai phép bác.
  ra.nhomTheoVe = [];
  try {
    const hs = boKhuonMau ? hoSoChu({ boKhuonMau: true }) : hoSoChu();
    const daGiu = new Set([...ma4PheuToanBo, ...ra.nhomConLai, ...ra.nhomTheoHoSo]);
    const daBacVe = new Set(biBac.map((b) => b.ma4));
    const chuongCo = new Set(ra.chuongGiu.map((c) => c.ma2));
    const chuongThem = [];
    let them = [];
    for (const ve of tachVe(cauHs)) {
      for (const c of hs.chamChuong(ve, SO_CHUONG_MOI_VE)) if (!chuongCo.has(c.ma2)) { chuongCo.add(c.ma2); chuongThem.push({ ma2: c.ma2, tu: 'VE' }); }
      for (const x of hs.chamNhomTheoChuong(ve, SO_NHOM_MOI_VE)) if (!daGiu.has(x.ma4) && !daBacVe.has(x.ma4) && !them.includes(x.ma4)) them.push(x.ma4);
    }
    if (them.length) {
      let bacTruc = new Map();
      try { bacTruc = new Map(chaySoiTruc(them.map((m) => ({ ma4: m, ten: tenDayDu(m) })).filter((u) => u.ten != null), T).biBac.map((x) => [x.ma4, x])); } catch { /* giữ rỗng */ }
      const giu = [];
      for (const m of them) {
        if (tenDayDu(m) == null) continue;
        const tr = bacTruc.get(m);
        if (traiVatLieu(m, hoHang)) biBac.push({ ma4: m, lyDo: `Vật liệu của hàng (${[...hoHang].join(', ')}) trái với vật liệu tên nhóm yêu cầu.`, cau: `bieu:${m}`, tu: 'VE' });
        else if (tr) biBac.push({ ma4: m, lyDo: `Trái trục ${tr.truc}: ${tr.lyDo}.`, cau: `bieu:${m}`, truc: tr.truc, tu: 'VE' });
        else giu.push(m);
      }
      them = giu;
    }
    ra.nhomTheoVe = them;
    ra.chuongGiu = [...ra.chuongGiu, ...chuongThem];
  } catch { /* đọc từng vế hỏng thì lưới còn các tầng kia */ }
  // Soi mệnh đề loại trừ cấp Chương/Phần: kéo đích LOAI_SANG vào lưới giữ (cộng thêm, không xoá nhóm cũ) và lọc chương theo chú giải.
  let chuongBiBacLuat = new Map();
  try {
    const luoiTruocLuat = [...ma4PheuToanBo, ...ra.nhomConLai, ...ra.nhomTheoHoSo, ...ra.nhomTheoVe];
    const daGiuLuat = new Set(luoiTruocLuat);
    const daBacLuat = new Set(biBac.map((b) => b.ma4));
    let hsDung = null;
    try { hsDung = boKhuonMau ? hoSoChu({ boKhuonMau: true }) : hoSoChu(); } catch { hsDung = null; }
    const kqLuat = soiLuatChuong({
      moTa: tTruyVan,
      banChat,
      chuongGiu: ra.chuongGiu,
      luoiNhom: luoiTruocLuat,
      hoSo: hsDung,
    });
    const nhomUngVienLuat = [];
    for (const x of kqLuat.nhomThem || []) {
      if (!daGiuLuat.has(x.ma4) && !daBacLuat.has(x.ma4) && !nhomUngVienLuat.includes(x.ma4)) nhomUngVienLuat.push(x.ma4);
    }
    if (nhomUngVienLuat.length) {
      let bacTruc = new Map();
      try { bacTruc = new Map(chaySoiTruc(nhomUngVienLuat.map((m) => ({ ma4: m, ten: tenDayDu(m) })).filter((u) => u.ten != null), T).biBac.map((x) => [x.ma4, x])); } catch { /* giữ rỗng */ }
      for (const m of nhomUngVienLuat) {
        if (tenDayDu(m) == null) continue;
        const tr = bacTruc.get(m);
        if (traiVatLieu(m, hoHang)) biBac.push({ ma4: m, lyDo: `Vật liệu của hàng (${[...hoHang].join(', ')}) trái với vật liệu tên nhóm yêu cầu.`, cau: `bieu:${m}`, tu: 'LUAT_CHUONG' });
        else if (tr) biBac.push({ ma4: m, lyDo: `Trái trục ${tr.truc}: ${tr.lyDo}.`, cau: `bieu:${m}`, truc: tr.truc, tu: 'LUAT_CHUONG' });
        else ra.nhomTheoVe.push(m);
      }
    }
    const chuongDaCo = new Set(ra.chuongGiu.map((c) => c.ma2));
    for (const c of kqLuat.chuongThem || []) {
      if (!chuongDaCo.has(c.ma2)) {
        chuongDaCo.add(c.ma2);
        ra.chuongGiu.push({ ma2: c.ma2, tu: 'LOAI_SANG', cau: c.cau });
      }
    }
    chuongBiBacLuat = new Map((kqLuat.chuongBiBac || []).map((x) => [x.ma2, x]));
  } catch { /* soi luật chương hỏng thì giữ nguyên lưới */ }
  // Lọc chương trước: chương mà MỌI nhóm đều trái vật liệu hoặc trái trục khách nói rõ, hoặc khớp mệnh đề loại trừ toàn chương
  // vô điều kiện thì bác cả chương, có ghi lại. Chương có nhóm đang nằm trong lưới không bao giờ bị bác.
  ra.chuongBiBac = [];
  const luoi = [...ma4PheuToanBo, ...ra.nhomConLai, ...ra.nhomTheoHoSo, ...ra.nhomTheoVe];
  try {
    const st0 = soiOpts ? duKienCuaHang(T, soiOpts) : duKienCuaHang(T);
    const coDuKienTruc = Object.keys(st0.trangThai).length > 0 || Object.keys(st0.thongSo).length > 0;
    if (hoHang.size || coDuKienTruc || chuongBiBacLuat.size) {
      const chuongCoLuoi = new Set(luoi.map((m) => m.slice(0, 2)));
      const giuCh = [];
      for (const c of ra.chuongGiu) {
        const ds = chuongCoLuoi.has(c.ma2) ? [] : moiNhomCuaChuong(c.ma2);
        if (!ds.length) { giuCh.push(c); continue; }
        let song = ds.length;
        let quaVatLieu = ds;
        if (hoHang.size || coDuKienTruc) {
          quaVatLieu = ds.filter((m) => !traiVatLieu(m, hoHang));
          song = quaVatLieu.length;
          if (song && coDuKienTruc) {
            const bac = new Set(chaySoiTruc(quaVatLieu.map((m) => ({ ma4: m, ten: tenDayDu(m) })).filter((u) => u.ten != null), T).biBac.map((x) => x.ma4));
            song = quaVatLieu.filter((m) => !bac.has(m)).length;
          }
        }
        if (song === 0) {
          ra.chuongBiBac.push({ ma2: c.ma2, soNhom: ds.length, lyDo: quaVatLieu.length ? 'MOI_NHOM_TRAI_TRUC_HOAC_VAT_LIEU' : 'MOI_NHOM_TRAI_VAT_LIEU' });
        } else if (chuongBiBacLuat.has(c.ma2)) {
          const bLuat = chuongBiBacLuat.get(c.ma2);
          ra.chuongBiBac.push({ ma2: c.ma2, soNhom: ds.length, lyDo: bLuat.lyDo, cau: bLuat.cau, dich: bLuat.dich });
        } else {
          giuCh.push(c);
        }
      }
      ra.chuongGiu = giuCh;
    }
  } catch { /* phép bác chương hỏng thì giữ nguyên mọi chương */ }
  // Thứ tự đọc: xen thứ tự hồ sơ chữ (đã tính điểm chương) với thứ tự phễu theo MAU_XEN_THU_TU, rồi tới phần còn lại của lưới.
  // SO_NHOM_XET_CAU_HOI chỗ đầu là cửa sổ chọn câu hỏi cho khách; sau đó phễu đọc lại từ đầu theo điểm có tính từ điển.
  {
    const trongLuoi = new Set(luoi);
    const pheu = trang1.map((x) => x.ma4);
    const nguon = { HO_SO: thuTuHoSo.filter((m) => trongLuoi.has(m)), PHEU: pheu };
    const vt = { HO_SO: 0, PHEU: 0 };
    const daXep = new Set();
    const thuTu = [];
    for (let buoc = 0; thuTu.length < SO_NHOM_DOC_TRUOC && (vt.HO_SO < nguon.HO_SO.length || vt.PHEU < nguon.PHEU.length); buoc += 1) {
      if (chiThem && thuTu.length === SO_NHOM_XET_CAU_HOI) { nguon.PHEU = [...trang1].sort(theoDiem).map((x) => x.ma4); vt.PHEU = 0; }
      const k = MAU_XEN_THU_TU[buoc % MAU_XEN_THU_TU.length];
      while (vt[k] < nguon[k].length && daXep.has(nguon[k][vt[k]])) vt[k] += 1;
      if (vt[k] < nguon[k].length) { thuTu.push(nguon[k][vt[k]]); daXep.add(nguon[k][vt[k]]); }
    }
    for (const m of luoi) { if (thuTu.length >= SO_NHOM_DOC_TRUOC) break; if (!daXep.has(m)) { thuTu.push(m); daXep.add(m); } }
    ra.thuTuDoc = thuTu;
    ra.nhomDocDau = thuTu.slice(0, SO_NHOM_DOC_DAU_CO_TEN).map((m) => ({ ma4: m, ten: String(tenDayDu(m) || '').slice(0, 60) }));
  }
  ra.thongKe.soChuongBiBac = ra.chuongBiBac.length;
  ra.thongKe.soNhomTheoHoSo = ra.nhomTheoHoSo.length;
  ra.thongKe.soNhomBiBac = ra.biBac.length;
  ra.thongKe.soNhomDaThayThem = ra.nhomDaThay.length;
  ra.thongKe.soNhomConLai = ra.nhomConLai.length;
  ra.thongKe.soChuongGiu = ra.chuongGiu.length;
  ra.thongKe.soNhomTheoVe = ra.nhomTheoVe.length;
  ra.thongKe.soNhomGiu = luoi.length;
  // Trục còn thiếu: xét 5 nhóm đứng đầu thứ tự đọc thuTuDoc (dự phòng 5 nhóm đầu bảng nếu thuTuDoc rỗng).
  // Lọc câu hỏi lạc đề (#2989): chỉ giữ câu chạm ít nhất 1 trong 2 nhóm đứng đầu và có ít nhất 2 nhóm cùng chương 2 số
  // (hoặc cùng họ vải dệt Chương 50–60, ví dụ phân biệt vải dệt thoi 52.08 với vải dệt kim 60.05 khi đứng top-2).
  try {
    const topHoi = ra.thuTuDoc.length
      ? ra.thuTuDoc.slice(0, SO_NHOM_XET_CAU_HOI)
      : ra.truongHop.slice(0, SO_NHOM_XET_CAU_HOI).map((x) => x.ma4);
    const top2 = new Set(topHoi.slice(0, 2));
    const laHoDet = (m) => { const ch = Number(String(m).slice(0, 2)); return ch >= 50 && ch <= 60; };
    const cauLienQuan = (c) => {
      const dsMa = (c.nhom || []).map((n) => n.ma4);
      if (!dsMa.some((m) => top2.has(m))) return false;
      const demCh = new Map();
      for (const m of dsMa) { const ch = m.slice(0, 2); demCh.set(ch, (demCh.get(ch) || 0) + 1); }
      if ([...demCh.values()].some((v) => v >= 2)) return true;
      return dsMa.filter(laHoDet).length >= 2 && dsMa.some((m) => top2.has(m) && laHoDet(m));
    };
    const st = chaySoiTruc(topHoi.map((ma4) => ({ ma4, ten: tenDayDu(ma4) })).filter((u) => u.ten != null), T);
    ra.cauHoiTruc = st.cauHoi.filter(cauLienQuan).slice(0, 4).map((c) => ({ truc: c.truc, cauHoi: c.cauHoi, nhom: c.nhom.slice(0, 8) }));
    if (Object.keys(st.duKien.trangThai).length || Object.keys(st.duKien.thongSo).length) ra.duKienTruc = { trangThai: st.duKien.trangThai, thongSo: Object.fromEntries(Object.entries(st.duKien.thongSo).map(([k, v]) => [k, { min: Number.isFinite(v.min) ? v.min : null, max: Number.isFinite(v.max) ? v.max : null }])) };
  } catch { /* giữ rỗng */ }
  try {
    ra.canhBaoChuong = canhBaoLuatChuong({ moTa: T, chuongGiu: ra.chuongGiu, thuTuDoc: ra.thuTuDoc });
  } catch { /* giữ rỗng */ }
  ra.thongKe.soCauHoiTruc = ra.cauHoiTruc.length;
  ra.thongKe.soCanhBaoChuong = ra.canhBaoChuong.length;
  // Nén gói dưới trần 8 KB (có dự phòng để sau khi gắn ,"kichThuoc":xxxx tổng JSON vẫn không quá 8192 byte):
  // ưu tiên rút gọn huongDan, trường phụ của vong/biBac/truongHop/cauHoiTruc/canhBaoChuong trước khi phải bớt nhóm ở truongHop.
  if (qua()) ra.huongDan = HUONG_DAN_GON;
  if (qua()) for (const v of ra.vong) delete v.nhomMoi;
  if (qua()) for (const c of ra.cauHoiTruc) c.nhom = c.nhom.map((n) => ({ ma4: n.ma4 }));
  if (qua()) ra.cauHoiTruc = ra.cauHoiTruc.slice(0, 2);
  if (qua()) for (const cb of ra.canhBaoChuong) { delete cb.trich; if (cb.cauHoi) cb.cauHoi = cb.cauHoi.slice(0, 80); }
  if (qua()) ra.biBac = ra.biBac.map((x) => (x.tu ? { ma4: x.ma4, lyDo: lyDoGon(x), tu: x.tu } : x));
  if (qua()) for (const x of ra.nhomDocDau) delete x.ten;
  if (qua()) for (const x of ra.truongHop) x.ten = x.ten.slice(0, 60);
  if (qua()) for (const x of ra.truongHop) x.ten = x.ten.slice(0, 40);
  if (qua()) for (const x of ra.biBac) { delete x.ten; if (x.lyDo) x.lyDo = x.lyDo.slice(0, 80); }
  if (qua()) for (const x of ra.truongHop) delete x.thay;
  if (qua()) for (const x of ra.truongHop) { delete x.bangChungTen; delete x.noiNhanBoPhan; }
  if (qua()) ra.biBac = ra.biBac.map((x) => ({ ma4: x.ma4, lyDo: lyDoGon(x), ...(x.tu ? { tu: x.tu } : {}) }));
  if (qua()) for (const v of ra.vong) { delete v.sauVong; if (v.cachDoc !== 'NGUYEN_VAN' && v.cauTim) v.cauTim = v.cauTim.slice(0, 40); }
  if (qua()) for (const c of ra.chuongGiu) { delete c.diem; delete c.soNhom; delete c.diemHoSo; delete c.cau; }
  if (qua()) ra.cauHoiTruc = ra.cauHoiTruc.slice(0, 1);
  if (qua()) ra.canhBaoChuong = ra.canhBaoChuong.slice(0, 2);
  if (qua()) ra.canhBaoChuong = ra.canhBaoChuong.slice(0, 1);
  if (qua()) ra.canhBaoChuong = [];
  // Chặn cuối: nếu vẫn quá trần thì chuyển dần nhóm đuôi (ưu tiên đẩy nhóm không thuộc giuChacNguyenVan trước) sang nhomDaThay.
  while (qua() && ra.truongHop.length > 3) {
    let idx = ra.truongHop.length - 1;
    if (trang === 1) {
      while (idx >= 0 && giuChacNguyenVan.has(ra.truongHop[idx].ma4)) idx -= 1;
      if (idx < 0) idx = ra.truongHop.length - 1;
    }
    const [bo] = ra.truongHop.splice(idx, 1);
    ra.nhomDaThay.unshift(bo.ma4);
  }
  ra.thongKe.soNhomTraVe = ra.truongHop.length;
  ra.thongKe.soNhomDaThayThem = ra.nhomDaThay.length;
  ra.thongKe.soCauHoiTruc = ra.cauHoiTruc.length;
  ra.thongKe.soCanhBaoChuong = ra.canhBaoChuong.length;
  ra.kichThuoc = Buffer.byteLength(JSON.stringify(ra));
  return ra;
}

module.exports = {
  nhomConLaiCuaChuong, moiNhomCuaChuong, tachVe, lapCacTruongHop, cacCachDoc, TRAN_KICH_THUOC };
