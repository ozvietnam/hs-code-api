// lib/tri-thuc/ghep-chuoi.js — Bộ ghép chuỗi (khế ước S9, ADR-0021): một lượt hội thoại đi qua ĐỦ các mảnh đã có.
//
// Trước mô-đun này, cầu nối S7 (noi-hoi-thoai-bo-di-bac.js) chỉ gọi bộ đi bậc. Ở bậc nhóm 4 số, bộ đi bậc chỉ có câu "chọn nhóm
// nào" — câu tham chiếu, khách không trả lời được — nên máy gần như không hỏi gì (đo 13/12/2026: 4 câu trên 182 ca) và trả bảng
// rẽ nhánh lấy từ phễu, thiếu mã đúng ở khoảng một nửa số ca.
//
// Mỗi lượt là HÀM THUẦN của sổ ca (tính lại từ đầu, không giữ trạng thái riêng):
//   0. Bộ đi bậc tự đi trước. Nếu nó chốt được bằng vết đạt tới bậc 8 thì lấy kết quả đó: bằng chứng khẳng định thắng loại trừ.
//   1. Chữ của khách (không gồm câu trả lời câu đóng)  →  lapCacTruongHop  →  thứ tự đọc.
//      CỬA SỔ = SO_NHOM_HOI nhóm đọc đầu. Đó là các ứng viên bậc 4.
//   2. Cửa sổ  →  hopNhatCauHoi (cửa S8)  →  câu dữ kiện có `giu[]`.
//   3. Dữ kiện đứng được trong sổ ca  →  apDungTraLoi  →  loại ứng viên, kèm căn cứ.
//      Một dữ kiện bác TOÀN BỘ nhóm còn sống là bằng chứng nhóm đúng nằm ngoài cửa sổ: loại cả cửa sổ bằng chính dữ kiện đó rồi
//      TRƯỢT cửa sổ sang các nhóm kế tiếp của thứ tự đọc. Hết thứ tự đọc thì báo hết ứng viên, không giả vờ còn.
//   4. Còn từ hai nhóm: dựng lại câu hỏi trên các nhóm còn sống rồi giao luật dừng S7 (quyetLoiRa) — hỏi tiếp hoặc trả lời có
//      điều kiện. Còn đúng một nhóm: giao bộ đi bậc đi tiếp từ nhóm đó (đường T2) qua cầu nối S7 sẵn có.
//   5. KHÔNG HỎI LẠI CÙNG MỘT CÂU (quy tắc G8). Chú giải của nhiều nhóm chép cùng một mô tả bằng chữ gần như y hệt ("Dụng cụ cầm
//      tay hoạt động bằng khí nén, thủy lực…" đứng trong chú giải của 84.59, 84.64, 84.65). Mỗi cặp nhóm sinh một câu riêng, nên
//      khách bị hỏi một ý ba lần. Hai câu Có / Không là CÙNG MỘT CÂU (cungMotCau) khi chữ gần như trùng nhau VÀ cùng chiều trên
//      một nhóm chung (cùng một lựa chọn giữ nhóm đó ở cả hai câu). Câu trả lời của khách cho câu này được áp cho câu kia theo
//      nhánh của chính câu kia; câu kia không được hỏi nữa.
//   6. HỎI THẲNG HÀNG LÀ GÌ (quy tắc G10, chỉ khi `opts.nhanDangNhom` bật). Các câu của bước 2 đều là câu loại trừ từng cặp:
//      hỏi hết câu vẫn thường còn từ ba nhóm, và nhóm đúng đứng ngoài cửa sổ thì không có câu nào kéo nó vào. Câu nhận dạng nhóm
//      (dau-doc-cau-hoi/nhan-dang-nhom.js) đưa chữ của từng nhóm trong cửa sổ cho khách chọn một, kèm lựa chọn "Không mô tả nào ở
//      trên đúng". Khách chọn một nhóm: các nhóm khác của cửa sổ bị loại, căn cứ là chữ của nhóm được chọn. Khách chọn "không mô tả
//      nào": cả cửa sổ bị loại bằng chính chữ của từng nhóm, cửa sổ TRƯỢT sang các nhóm chờ xét. Khách không rõ: quay về các câu
//      của bước 2. Câu nhận dạng luôn đi MỘT MÌNH trong lượt và đi trước các câu loại trừ.
//   7. NHÓM DO KHÁCH NHẬN DẠNG THÌ KHÔNG CHỐT (quy tắc G11). Một lựa chọn của khách không phải bằng chứng độc lập về hàng: người
//      trả lời đối kháng chọn đại lựa chọn đầu vẫn dắt được máy tới một mã 8 số. Ca nào có lựa chọn nhận dạng nhóm đứng được mà
//      luật dừng S7 trả CHOT thì bộ ghép chuỗi hạ lối ra thành CO_DIEU_KIEN một dòng: "nếu hàng đúng mô tả của nhóm đó thì mã là …".
//      Câu trả lời "không mô tả nào" cũng tính (nhóm còn lại sau khi khách gạt các nhóm khác chưa có bằng chứng độc lập).
//      Mã chốt nằm ngoài nhóm khách đã chọn là hai nguồn trái nhau: chuyển chuyên gia.
//   8. CHỌN LỆCH CHƯƠNG THÌ HỎI LẠI (quy tắc G14, chỉ khi `opts.xacNhanLechChuong` bật). Khách chọn ở câu nhận dạng một nhóm khác
//      chương với nhóm đứng đầu cửa sổ: máy hỏi lại một câu nhận dạng chỉ gồm hai nhóm đó trước khi đi theo (xem xetXacNhanLech).
// Mô-đun KHÔNG tự chốt: lối ra CHOT chỉ đến từ luật dừng S7 khi vết của bộ đi bậc đạt tới bậc 8.
// Ghi `soCa.ghepChuoi` để thước đo và người soát biết ca dừng ở đâu. Không LLM, không ghi gì. Chưa nối đường khách nào.
'use strict';

const { lapCacTruongHop } = require('./cac-truong-hop');
const { hopNhatCauHoi, apDungTraLoi, cauTachDuoc, phanLoaiCau } = require('./cua-cau-hoi');
const { quyetLoiRa, kiemBangChung, GOI_Y_CHUYEN_GIA, TRAN_LUOT_HOI } = require('./hoi-thoai');
const { chayMotLuotHoiThoai, rutDuKienHopLe } = require('./noi-hoi-thoai-bo-di-bac');
const { nutTuKhoaChonDuoi, GIA_TRI_LOI_THOAT_CAY_BIEU } = require('./bo-di-bac/cay-va-vet');
const { chuanMaBieu } = require('./bac-bieu');
const { hieuHangBuoc0 } = require('./buoc-0-hieu-hang');
const { chuanHoaB0, TRANG_THAI_B0 } = require('./dinh-danh-b0');
const { KHONG_MO_TA_NAO, laKhoaNhanDang, nhomCuaGiaTri, chuNhom, dauDocNhanDangNhom, khoaNhanDang } = require('./dau-doc-cau-hoi/nhan-dang-nhom');

const PHIEN_BAN = 's9-ghep-chuoi@4';
const LY_DO_BAC_NHOM_NHAN_DANG = 'BAC_NHOM_NHAN_DANG';
/** G14: lý do của câu nhận dạng hai lựa chọn hỏi lại khi khách chọn nhóm khác chương với nhóm máy xếp đầu cửa sổ. */
const LY_DO_XAC_NHAN_LECH_CHUONG = 'XAC_NHAN_LECH_CHUONG';
const KHOA_HOI_MO_BUOC_0 = 'hoiMoBuoc0';
const NGUON_HOI_MO_BUOC_0 = 'BUOC_0_CAU_MO';
const VAI_TRO_HOP_LE_MO = new Set(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const HINH_THUC_HOP_LE_MO = new Set(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO']);
const TU_NOI_NHAN_MO_DAU = new Set([
  'của', 'và', 'hoặc', 'cho', 'trong', 'để', 'từ', 'đến', 'với', 'là', 'có', 'không',
  'các', 'những', 'một', 'khi', 'như', 'trên', 'dưới', 'bằng', 'vào', 'ra', 'theo',
  'hiệu', 'nhãn', 'mã', 'mẫu', 'tm', 'model', 'code', 'no', 'item', 'pn', 'sn', 'sku', 'lot', 'ver',
]);
const RE_KY_TU_HAN = /\p{Script=Han}/u;
/** Số nhóm trong cửa sổ. Cửa S8 hiện chỉ dựng câu sổ tay cho 5 ứng viên đầu, nên để 5. Đổi một chỗ. */
const SO_NHOM_HOI = 5;
/** Trần số lần trượt cửa sổ trong một lượt (thứ tự đọc dài tối đa 40 nhóm). */
const TRAN_TRUOT = 8;
const DAI_CHU_TOI_DA = 4000;

/**
 * Ngưỡng coi hai câu Có / Không là cùng một câu viết bằng chữ của hai chú giải khác nhau (tỉ lệ từ chung trên tổng số từ khác
 * nhau của hai câu). Đo 14/12/2026 trên 40.515 cặp mô tả loại trừ cùng nhóm đích của sổ tay: từ 0,8 trở lên có 1.970 cặp
 * (1.398 cặp trùng nguyên văn), soát mẫu đều là một mô tả chép lại; dưới 0,6 bắt đầu có cặp khác nghĩa ("Tinh dầu mù tạt" và
 * "Tinh dầu", xỉ niken và xỉ nhôm).
 */
const NGUONG_CUNG_CAU = 0.8;
/** Câu nhận diện: "Hàng có phải là "<mô tả của nhóm X>" không?" — dựng từ mục loại trừ của sổ tay (lib/hop-dong-cau-hoi.js). */
const KHUON_NHAN_DIEN = /^Hàng có phải là "/u;

const mang = (x) => (Array.isArray(x) ? x : []);
const sao = (x) => JSON.parse(JSON.stringify(x));
/** Bỏ dấu thanh (giữ dấu mũ, dấu móc) để "thuỷ" và "thủy" là một từ, rồi tách thành tập từ. */
const tapTu = (s) => new Set(String(s == null ? '' : s).normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
function doGiongChu(a, b) {
  const A = tapTu(a); const B = tapTu(b);
  if (!A.size || !B.size) return 0;
  let chung = 0;
  for (const x of A) if (B.has(x)) chung += 1;
  return chung / (A.size + B.size - chung);
}
const laCoKhong = (c) => { const v = mang(c && c.luaChon).map((o) => String(o.value)).sort(); return v.length === 2 && v[0] === 'CO' && v[1] === 'KHONG'; };
/** Nhóm mà nhánh "Có" của một câu nhận diện giữ lại; null khi câu không phải câu nhận diện. */
function nhomNhanDien(c) {
  if (!laCoKhong(c) || !KHUON_NHAN_DIEN.test(String(c.noiDung || ''))) return null;
  const giu = mang((mang(c.luaChon).find((o) => String(o.value) === 'CO') || {}).giu).map(String);
  return giu.length === 1 ? giu[0] : null;
}

const giuCua = (c, giaTri) => mang((mang(c && c.luaChon).find((o) => String(o.value) === giaTri) || {}).giu).map(String);

/**
 * Hai câu Có / Không có phải CÙNG MỘT CÂU không (quy tắc G8). Trả độ giống từ 0 đến 1; từ NGUONG_CUNG_CAU trở lên là cùng câu.
 * Hai điều kiện, thiếu một là 0:
 *   1. CÙNG CHIỀU trên một nhóm chung: có một nhóm mà cùng một lựa chọn (Có, hoặc Không) giữ nó ở cả hai câu. Đây là điều kiện
 *      an toàn: nhờ nó, áp câu trả lời của câu này cho câu kia không bao giờ loại nhóm mà chính câu trả lời đó vừa giữ. Nó cũng
 *      chặn cặp câu trái nghĩa có cùng tập từ ("đã nấu chín chưa" và "chưa nấu chín"): hai câu đó giữ nhóm chung bằng hai lựa
 *      chọn khác nhau. Đo 14/12/2026: bản chỉ so chữ, thiếu điều kiện này, làm 7 ca trên 1.815 mất mã đúng khỏi bảng.
 *   2. Chữ gần như trùng: độ giống theo tập từ của hai câu.
 */
function cungMotCau(a, b) {
  if (!laCoKhong(a) || !laCoKhong(b)) return 0;
  if (!['CO', 'KHONG'].some((v) => giuCua(a, v).some((m) => giuCua(b, v).includes(m)))) return 0;
  return doGiongChu(a.noiDung, b.noiDung);
}

/**
 * Quy tắc G8, phần suy: với mỗi câu Có / Không CHƯA hỏi, tìm các câu Có / Không ĐÃ hỏi (trong cùng danh sách) là cùng một câu
 * với nó (cungMotCau). Trả Map khoá → { giaTri, tuKhoa, doGiong }:
 *   giaTri = 'CO' | 'KHONG' khi mọi câu trùng đã có câu trả lời đứng được và các câu trả lời giống nhau (tuKhoa = khoá của câu
 *            khách đã trả lời, là bằng chứng của phép loại);
 *   giaTri = 'KHONG_RO' khi câu trùng đã hỏi mà khách không trả lời được, hoặc các câu trả lời trái nhau: không áp gì, và
 *            cũng không hỏi lại.
 */
function suyTuCauDaHoi(dsCau, hopLe, daHoi) {
  const coKhong = mang(dsCau).filter(laCoKhong);
  const nguon = coKhong.filter((c) => daHoi.has(c.khoa));
  const ra = new Map();
  for (const c of coKhong) {
    if (daHoi.has(c.khoa)) continue;
    const trung = nguon.map((n) => ({ n, d: cungMotCau(n, c) })).filter((x) => x.d >= NGUONG_CUNG_CAU).sort((x, y) => y.d - x.d || (x.n.khoa < y.n.khoa ? -1 : 1));
    if (!trung.length) continue;
    const gt = new Set(trung.map((x) => (hopLe.has(x.n.khoa) ? String(hopLe.get(x.n.khoa)) : 'KHONG_RO')));
    const giaTri = gt.size === 1 && [...gt][0] !== 'KHONG_RO' ? [...gt][0] : 'KHONG_RO';
    ra.set(c.khoa, { giaTri, tuKhoa: trung[0].n.khoa, doGiong: Math.round(trung[0].d * 100) / 100 });
  }
  return ra;
}

/** Từ có nghĩa dùng để kiểm tra câu trả lời mở có thêm thông tin mới hay không và đếm lời mở đầu có nghĩa (quy tắc 6b: cắt trần trước khi tách). */
function tapTuCoNghia(chuoi) {
  const sach = String(chuoi == null ? '' : chuoi).slice(0, DAI_CHU_TOI_DA * 5).normalize('NFC').toLowerCase().trim();
  if (!sach) return new Set();
  const tokens = sach.match(/[\p{L}\p{N}]+/gu) || [];
  const ra = new Set();
  for (const t of tokens) {
    if ((/^\p{L}{2,}$/u.test(t) || RE_KY_TU_HAN.test(t)) && !TU_NOI_NHAN_MO_DAU.has(t)) ra.add(t);
  }
  return ra;
}

/** Lời mở đầu không có nghĩa theo chuẩn thước đo: dưới 3 từ chữ cái Unicode >= 2 ký tự không thuộc tập từ nối/nhãn. */
function laMoDauKhongNghia(moDau) {
  const sach = String(moDau == null ? '' : moDau).slice(0, DAI_CHU_TOI_DA * 5).normalize('NFC').toLowerCase().trim();
  const tokens = sach.match(/[\p{L}\p{N}]+/gu) || [];
  const dem = tokens.filter((t) => /^\p{L}{2,}$/u.test(t) && !TU_NOI_NHAN_MO_DAU.has(t)).length;
  return dem < 3;
}

/**
 * Chữ dùng để TÌM ứng viên: lời mô tả của khách và chữ tài liệu, KHÔNG gồm các lượt trả lời câu hỏi đóng (lượt có `traLoiCho`).
 * Riêng lượt trả lời câu hỏi mở Bước 0 (`hoiMoBuoc0`, không phải "không rõ", và có thêm ít nhất một từ có nghĩa mới) ĐƯỢC tính vào chữ tìm ứng viên (quy tắc G12).
 * Câu trả lời câu đóng ("Có", "Dưới 600 mm") tác động lên ứng viên qua apDungTraLoi, không qua tìm kiếm.
 * Quá trần thì giữ lời mở đầu VÀ phần mới nhất (nơi khách bổ sung, làm rõ), bỏ phần giữa.
 */
function chuCuaKhach(soCa) {
  const vanBan = mang(soCa && soCa.vanBanKhach).filter(Boolean);
  const goc = [];
  for (const v of vanBan) {
    if (mang(v.traLoiCho).length) continue;
    const s = String(v.chu || '').trim();
    if (s) goc.push(s);
  }
  let moHopLe = false;
  if (vanBan.some((v) => v && v.vai === 'KHACH' && mang(v.traLoiCho).length === 1 && String(v.traLoiCho[0]) === KHOA_HOI_MO_BUOC_0)) {
    const { hopLe } = rutDuKienHopLe(soCa);
    moHopLe = hopLe.has(KHOA_HOI_MO_BUOC_0);
  }
  const tuGoc = moHopLe ? tapTuCoNghia(goc.join(' ; ')) : null;
  const ds = [];
  for (const v of vanBan) {
    const tl = mang(v.traLoiCho).map(String);
    const s = String(v.chu || '').trim();
    if (!s) continue;
    if (!tl.length) { ds.push(s); continue; }
    if (moHopLe && v.vai === 'KHACH' && tl.length === 1 && tl[0] === KHOA_HOI_MO_BUOC_0) {
      const tuMoi = tapTuCoNghia(s);
      if ([...tuMoi].some((w) => !tuGoc.has(w))) ds.push(s);
    }
  }
  const tat = ds.join(' ; ');
  if (tat.length <= DAI_CHU_TOI_DA) return tat;
  const nua = Math.floor(DAI_CHU_TOI_DA / 2);
  return `${tat.slice(0, nua - 3)} ; ${tat.slice(tat.length - nua)}`;
}

/** Nhóm 4 số đã bị khách gạt bằng "không mô tả nào" ở các câu nhận dạng nhóm đứng được trong sổ ca. */
function nhomBiKhachGatMap(soCa, hopLe) {
  const map = hopLe || rutDuKienHopLe(soCa).hopLe;
  const ra = new Map();
  for (const [k, v] of map.entries()) {
    if (!laKhoaNhanDang(k) || String(v) !== KHONG_MO_TA_NAO) continue;
    for (const ma of k.slice('nhanDangNhom:'.length).split('|')) {
      if (!ra.has(ma)) ra.set(ma, k);
    }
  }
  return ra;
}

/** G13: nhóm 4 số đã bị khách bác ở câu cây biểu đầu tiên bằng lựa chọn "Không mục nào đúng với hàng của tôi". */
function nhomBiBacCayBieuMap(soCa, hopLe) {
  const map = hopLe || rutDuKienHopLe(soCa).hopLe;
  const ra = new Map();
  for (const [k, v] of map.entries()) {
    if (String(v) !== GIA_TRI_LOI_THOAT_CAY_BIEU) continue;
    const nut = nutTuKhoaChonDuoi(k);
    const ma4 = nut ? String(chuanMaBieu(nut) || '').replace(/:td\d+/g, '').slice(0, 4) : '';
    if (/^\d{4}$/.test(ma4) && !ra.has(ma4)) ra.set(ma4, k);
  }
  return ra;
}

/** Đã có ít nhất một lượt trả lời câu cây biểu dưới nhóm 4 số này (đã đứng được hoặc đã bị coi là không rõ). */
function daTraLoiCayBieuDuoiNhom(soCa, nhom4, hopLe) {
  const map = hopLe || rutDuKienHopLe(soCa).hopLe;
  const khongRo = new Set(mang(soCa && soCa.luotHoi && soCa.luotHoi.cauKhongRo).map(String));
  const ma4 = String(nhom4 || '').slice(0, 4);
  if (!/^\d{4}$/.test(ma4)) return false;
  for (const k of [...map.keys(), ...khongRo]) {
    const nut = nutTuKhoaChonDuoi(k);
    const maNut = nut ? String(chuanMaBieu(nut) || '').replace(/:td\d+/g, '') : '';
    if (maNut.startsWith(ma4)) return true;
  }
  return false;
}

/** Dựng câu hỏi mở của Bước 0 từ cauHoiMoCua4So, giữ nguyên văn chữ, căn cứ, vai trò và hình thức thu thập (Luật L2). */
function layCauHoiMoBuoc0(chu, opts = {}) {
  let b0 = null;
  try {
    b0 = (opts.hieuHangBuoc0 || hieuHangBuoc0)({ moTaKhach: String(chu || '') });
  } catch {
    return null;
  }
  const ds = mang(b0 && b0.cauHoiMoCua4So);
  const c0 = ds.find((c) => c && String(c.noiDung || '').trim() && phanLoaiCau(c.noiDung) === 'DU_KIEN' && mang(c.canCuCau).length > 0 && VAI_TRO_HOP_LE_MO.has(c.vaiTroNguoiTraLoi) && HINH_THUC_HOP_LE_MO.has(c.hinhThucThuThap));
  if (!c0) return null;
  return {
    khoa: KHOA_HOI_MO_BUOC_0,
    nguon: NGUON_HOI_MO_BUOC_0,
    loaiCau: 'DU_KIEN',
    cauMo: true,
    noiDung: String(c0.noiDung).trim(),
    canCuCau: sao(mang(c0.canCuCau)),
    vaiTroNguoiTraLoi: c0.vaiTroNguoiTraLoi,
    hinhThucThuThap: c0.hinhThucThuThap,
    luaChon: [],
    ungVienPhanBiet: [],
  };
}

/**
 * Bậc 4: cửa sổ ứng viên theo thứ tự đọc, câu hỏi của cửa S8, và kết quả áp các dữ kiện đứng được (có trượt cửa sổ).
 * Trả { docDau, conSong, biLoai, cauCoTheHoi, boQua, soLanTruot, hetThuTuDoc, choXet, nhanDang, cauNhanDangCho } hoặc null khi thứ tự
 * đọc không có nhóm nào.
 *   docDau : mọi nhóm đã từng vào cửa sổ trong lượt này, theo thứ tự đọc.
 *   boQua  : câu tách được nhưng không hỏi vì quy tắc G8 (không hỏi lại cùng một câu), kèm lý do.
 *   choXet : các nhóm của thứ tự đọc chưa vào cửa sổ.
 *   nhanDang       : { khoa, giaTri, nhom } khi khách đã chọn một nhóm ở câu nhận dạng (G10); null khi chưa.
 *   cauNhanDangCho : câu nhận dạng của cửa sổ hiện tại khi nó chưa từng được hỏi (G10); null khi không có. Chỉ đưa các nhóm còn sống.
 *   mauThuanNhanDang : khoá câu nhận dạng khi nhóm khách chọn đã bị một dữ kiện đứng được khác loại (G10); null khi không có.
 */
async function bacNhom(soCa, opts = {}) {
  const chu = chuCuaKhach(soCa);
  const soNhom = Number(opts.soNhom) > 0 ? Number(opts.soNhom) : SO_NHOM_HOI;
  const r = await (opts.lapCacTruongHop || lapCacTruongHop)(chu, { boKenh: mang(opts.boKenh) });
  const thuTu = [...new Set(mang(r && r.thuTuDoc).map(String).filter((m) => /^\d{4}$/.test(m)))];
  if (!thuTu.length) return null;
  const { hopLe } = rutDuKienHopLe(soCa);
  const daHoi = new Set(mang(soCa && soCa.luotHoi && soCa.luotHoi.cauDaHoi).map(String));
  const cungCau = new Map(); // khoá câu không cần hỏi nữa → { giaTri, tuKhoa, doGiong }
  const daNhanDien = new Set(); // nhóm X mà khách đã nhận "Có" ở một câu nhận diện
  const biLoai = [];
  let soLanTruot = 0;
  // G10 & G12: áp các câu nhận dạng đã có câu trả lời đứng được, lần lượt từ cửa sổ đầu. Mỗi lần khách nói "không mô tả nào" là một lần trượt.
  // Khi thứ tự đọc vừa tính lại trên chữ mới sau câu mở, các nhóm đã bị gạt ở cửa sổ cũ bằng "không mô tả nào" vẫn bị loại nếu xuất hiện lại.
  let batDau = 0;
  let viTri = 0;
  let conSong = [];
  let docDau = [];
  let choXet = [];
  let cauNhanDangCho = null;
  let mauThuanNhanDang = null; // khoá câu nhận dạng mà nhóm khách chọn đã bị một dữ kiện đứng được khác loại
  let daChon = null; // lựa chọn nhận dạng của cửa sổ hiện tại, chờ đối chiếu với các dữ kiện khác
  const biGatChiNhanDang = opts.nhanDangNhom ? nhomBiKhachGatMap(soCa, hopLe) : new Map();
  const batLoiThoatCayBieu = Boolean(opts.nhanDangNhom && opts.loiThoatCayBieu);
  const biBacCayBieu = batLoiThoatCayBieu ? nhomBiBacCayBieuMap(soCa, hopLe) : new Map();
  const biGatTatCa = new Map([...biBacCayBieu.entries(), ...biGatChiNhanDang.entries()]);
  let vuaBacNhomNhanDang = null;
  const khoaDaKhop = new Set();
  const loaiNhomBiGat = (ma, khoaCu) => {
    const t = chuNhom(ma);
    return { ma, bac: 4, canCuCau: t ? [{ idCau: `bieu:${ma}`, nguon: `bieu:${ma}`, trich: t }] : [{ idCau: `bieu:${ma}`, nguon: `bieu:${ma}` }], duKien: [khoaCu] };
  };
  const chonCuaSoSach = (startIdx) => {
    const khoaChuaKhop = new Set([...hopLe.entries()].filter(([k, v]) => laKhoaNhanDang(k) && String(v) === KHONG_MO_TA_NAO && !khoaDaKhop.has(k)).map(([k]) => k));
    const gat = new Map(biBacCayBieu.entries());
    for (const k of khoaChuaKhop) {
      for (const ma of k.slice('nhanDangNhom:'.length).split('|')) if (!gat.has(ma)) gat.set(ma, k);
    }
    const cuaSo = [];
    const daBoQua = [];
    let p = startIdx;
    while (p < thuTu.length && cuaSo.length < soNhom) {
      const m = thuTu[p];
      if (gat.has(m)) daBoQua.push({ ma: m, khoaCu: gat.get(m) });
      else cuaSo.push(m);
      p += 1;
    }
    const phanSau = thuTu.slice(p);
    const daBoQuaCuoi = cuaSo.length ? [] : phanSau.filter((m) => gat.has(m)).map((m) => ({ ma: m, khoaCu: gat.get(m) }));
    const conLai = phanSau.filter((m) => !gat.has(m));
    return { cuaSo, daBoQua: [...daBoQua, ...daBoQuaCuoi], posSau: cuaSo.length ? p : thuTu.length, conLai, gat };
  };
  const batXacNhanMotNhom = Boolean(opts.nhanDangNhom && opts.xacNhanMotNhom);
  // G14 (opts.xacNhanLechChuong, chỉ khi nhanDangNhom bật; mặc định TẮT). Đo #3057 lô 1 (khách là mô hình nhỏ, 1.692 ca): 351 ca
  // khách chọn sai nhóm ở câu G10 rồi máy đi theo tới một mã sai; 146 ca trong đó nhóm đúng đang đứng ĐẦU cửa sổ, 225 ca khách
  // chọn sang chương khác. Khi khách chọn một nhóm KHÁC CHƯƠNG với nhóm đứng đầu cửa sổ (nhóm máy xếp cao nhất còn được hỏi), máy
  // chưa đi theo ngay mà hỏi lại MỘT câu nhận dạng chỉ gồm hai nhóm đó (cùng đầu đọc G10, chữ nguyên văn của biểu thuế). Khách
  // giữ lựa chọn cũ: đi theo như trước. Khách chọn nhóm đầu: đổi sang nhóm đó. Khách nói "không mô tả nào": cả hai bị loại bằng
  // chữ của chính chúng, cửa sổ còn lại được hỏi tiếp. Khách không rõ: giữ lựa chọn cũ. G11 vẫn áp: không chốt.
  const batXacNhanLech = Boolean(opts.nhanDangNhom && opts.xacNhanLechChuong);
  // Nhóm của cửa sổ còn đứng sau khi áp các câu S8 khách đã trả lời (cùng cách vòng S8 bên dưới áp), để câu xác nhận không mời lại
  // một nhóm đã bị dữ kiện khác loại.
  const songSauS8 = (ds) => {
    let song = [...ds];
    const cau = hopNhatCauHoi({ ungVien: song, moTa: chu }).cauCoTheHoi;
    const suy = suyTuCauDaHoi(cau, hopLe, daHoi); // G8: câu cùng chữ với câu đã trả lời được áp theo, như vòng S8 bên dưới
    for (const c of cau) {
      const sy = hopLe.has(c.khoa) ? null : suy.get(c.khoa);
      const giaTri = hopLe.has(c.khoa) ? hopLe.get(c.khoa) : sy && sy.giaTri !== 'KHONG_RO' ? sy.giaTri : null;
      if (giaTri == null || !song.length || !mang(c.luaChon).some((o) => String(o.value) === String(giaTri))) continue;
      const a = apDungTraLoi(song, c, giaTri);
      if (a.biLoai.length) song = a.conSong;
    }
    return song;
  };
  const xetXacNhanLech = (cuaSoCur, maChon, q, posSauGoc) => {
    if (!maChon) return null;
    // Không lọc theo biGatTatCa: câu trả lời "không mô tả nào" của chính câu xác nhận gạt cả hai nhóm, lọc sẽ làm câu đó không còn tìm lại
    // được. Nhóm đầu là nhóm đứng đầu trong số nhóm còn đứng sau dữ kiện S8. Câu xác nhận đã có câu trả lời thì tìm lại theo nhóm đầu
    // TRƯỚC khi lọc nhóm bị bác ở cây biểu (G13), để lời khách đã nói không bị bỏ qua khi nhóm đầu bị bác sau đó.
    const songS8 = songSauS8(cuaSoCur);
    if (!songS8.includes(maChon)) return null;
    const dauGoc = songS8[0];
    const daTraLoiGoc = dauGoc && dauGoc !== maChon && dauGoc.slice(0, 2) !== maChon.slice(0, 2) && hopLe.has(khoaNhanDang([dauGoc, maChon]));
    const song = daTraLoiGoc ? songS8 : songS8.filter((m) => !biBacCayBieu.has(m));
    const dau = song[0];
    if (!dau || dau === maChon || dau.slice(0, 2) === maChon.slice(0, 2)) return null;
    // Câu xác nhận chỉ đưa hai nhóm; lựa chọn "không mô tả nào" giữ các nhóm khác của cửa sổ rồi tới phần sau của thứ tự đọc. Cửa sổ
    // sống của lượt vẫn là cả cửa sổ (không nhóm nào bị coi là đã loại khi chưa có câu trả lời).
    const choXet2 = [...song.filter((m) => m !== dau && m !== maChon), ...thuTu.slice(posSauGoc).filter((m) => !biGatTatCa.has(m))];
    const q2Goc = dauDocNhanDangNhom({ cuaSo: [dau, maChon], conLai: choXet2, choMotNhom: true }).cau[0];
    if (!q2Goc || q2Goc.khoa === q.khoa) return null;
    const q2 = { ...q2Goc, lyDoHoi: LY_DO_XAC_NHAN_LECH_CHUONG };
    const chon2 = hopLe.has(q2.khoa) ? q2.luaChon.find((o) => String(o.value) === String(hopLe.get(q2.khoa))) : null;
    if (!chon2) return daHoi.has(q2.khoa) ? null : { cho: q2 };
    khoaDaKhop.add(q2.khoa);
    if (chon2.value === KHONG_MO_TA_NAO) return { gatCaHai: [dau, maChon], q2 };
    const ma2 = nhomCuaGiaTri(chon2.value);
    return ma2 && ma2 !== maChon ? { doiSang: ma2, q2, chon2 } : null;
  };
  const xuLyCuaSoNhanDang = (cuaSoGoc, conLaiGoc, posSauGoc) => {
    let cuaSoCur = [...cuaSoGoc];
    while (cuaSoCur.length > 0) {
      const q = dauDocNhanDangNhom({ cuaSo: cuaSoCur, conLai: conLaiGoc, choMotNhom: batXacNhanMotNhom || Boolean(vuaBacNhomNhanDang) }).cau[0];
      const chon = q && hopLe.has(q.khoa) ? q.luaChon.find((o) => String(o.value) === String(hopLe.get(q.khoa))) : null;
      if (!chon) {
        if (q && daHoi.has(q.khoa)) vuaBacNhomNhanDang = null;
        else if (q) cauNhanDangCho = q;
        conSong = [...cuaSoCur];
        docDau.push(...cuaSoGoc);
        viTri = posSauGoc;
        choXet = thuTu.slice(posSauGoc).filter((m) => !biGatTatCa.has(m));
        return { tiepTuc: false };
      }
      const canCuCua = (ma) => q.canCuCau.filter((x) => x.idCau === `bieu:${ma}`).map((x) => ({ ...x }));
      khoaDaKhop.add(q.khoa);
      vuaBacNhomNhanDang = null;
      if (chon.value === KHONG_MO_TA_NAO) {
        biLoai.push(...cuaSoCur.map((ma) => ({ ma, bac: 4, canCuCau: canCuCua(ma), duKien: [q.khoa] })));
        cuaSoCur = [];
        break;
      }
      let maChon = nhomCuaGiaTri(chon.value);
      if (batLoiThoatCayBieu && biBacCayBieu.has(maChon)) {
        biLoai.push(loaiNhomBiGat(maChon, biBacCayBieu.get(maChon)));
        vuaBacNhomNhanDang = biBacCayBieu.get(maChon);
        cuaSoCur = cuaSoCur.filter((m) => m !== maChon);
        continue;
      }
      let khoaChon = q.khoa;
      let giaTriChon = String(chon.value);
      let canCuChon = canCuCua(maChon);
      const xn = batXacNhanLech ? xetXacNhanLech(cuaSoCur, maChon, q, posSauGoc) : null;
      if (xn && xn.cho) {
        cauNhanDangCho = xn.cho;
        conSong = [...cuaSoCur];
        docDau.push(...cuaSoGoc);
        viTri = posSauGoc;
        choXet = thuTu.slice(posSauGoc).filter((m) => !biGatTatCa.has(m));
        return { tiepTuc: false };
      }
      if (xn && xn.gatCaHai) {
        const canCu2 = (ma) => xn.q2.canCuCau.filter((x) => x.idCau === `bieu:${ma}`).map((x) => ({ ...x }));
        biLoai.push(...xn.gatCaHai.map((ma) => ({ ma, bac: 4, canCuCau: canCu2(ma), duKien: [xn.q2.khoa] })));
        cuaSoCur = cuaSoCur.filter((m) => !xn.gatCaHai.includes(m));
        continue;
      }
      if (xn && xn.doiSang) {
        maChon = xn.doiSang;
        khoaChon = xn.q2.khoa;
        giaTriChon = String(xn.chon2.value);
        canCuChon = xn.q2.canCuCau.filter((x) => x.idCau === `bieu:${maChon}`).map((x) => ({ ...x }));
        // G13 áp cho cả nhóm khách đổi sang: nhóm đó đã bị bác ở câu cây biểu thì loại nó và hỏi lại phần còn lại của cửa sổ.
        if (batLoiThoatCayBieu && biBacCayBieu.has(maChon)) {
          biLoai.push(loaiNhomBiGat(maChon, biBacCayBieu.get(maChon)));
          vuaBacNhomNhanDang = biBacCayBieu.get(maChon);
          cuaSoCur = cuaSoCur.filter((m) => m !== maChon);
          continue;
        }
      }
      conSong = [...cuaSoCur];
      docDau.push(...cuaSoGoc);
      viTri = posSauGoc;
      choXet = thuTu.slice(posSauGoc).filter((m) => !biGatTatCa.has(m));
      daChon = { khoa: khoaChon, giaTri: giaTriChon, nhom: maChon, canCu: canCuChon };
      return { tiepTuc: false };
    }
    docDau.push(...cuaSoGoc);
    return { tiepTuc: true };
  };
  if (opts.nhanDangNhom) {
    while (batDau < thuTu.length && soLanTruot <= TRAN_TRUOT) {
      const cuaSoTho = thuTu.slice(batDau, batDau + soNhom);
      const conLaiTho = thuTu.slice(batDau + cuaSoTho.length);
      const posTho = batDau + cuaSoTho.length;
      const qTho = dauDocNhanDangNhom({ cuaSo: cuaSoTho, conLai: conLaiTho, choMotNhom: batXacNhanMotNhom }).cau[0];
      if (qTho && hopLe.has(qTho.khoa)) {
        const chonTho = qTho.luaChon.find((o) => String(o.value) === String(hopLe.get(qTho.khoa)));
        if (chonTho) {
          const rTho = xuLyCuaSoNhanDang(cuaSoTho, conLaiTho, posTho);
          if (!rTho.tiepTuc) break;
          batDau = posTho;
          soLanTruot += 1;
          continue;
        }
      }
      const sach = chonCuaSoSach(batDau);
      for (const x of sach.daBoQua) biLoai.push(loaiNhomBiGat(x.ma, x.khoaCu));
      if (!sach.cuaSo.length) {
        docDau = [...thuTu];
        batDau = thuTu.length;
        viTri = thuTu.length;
        choXet = [];
        break;
      }
      const rSach = xuLyCuaSoNhanDang(sach.cuaSo, sach.conLai, sach.posSau);
      // docDau giữ mọi nhóm đã đọc qua theo thứ tự đọc gốc (kể cả nhóm bỏ qua trong cửa sổ sạch)
      docDau = thuTu.slice(0, sach.posSau);
      if (!rSach.tiepTuc) break;
      batDau = sach.posSau;
      soLanTruot += 1;
    }
    // Khách đã nói "không mô tả nào" cho tới hết thứ tự đọc (hoặc mọi nhóm trong thứ tự đọc mới đều đã từng bị gạt): không còn ứng viên.
    if (batDau >= thuTu.length || !conSong.length) return { docDau: [...thuTu], conSong: [], biLoai, cauCoTheHoi: [], boQua: [], soLanTruot, hetThuTuDoc: true, choXet: [], nhanDang: null, cauNhanDangCho: null, mauThuanNhanDang: null, vuaBacNhomNhanDang };
  } else {
    viTri = Math.min(batDau + soNhom, thuTu.length);
    conSong = thuTu.slice(batDau, viTri);
    docDau = thuTu.slice(0, viTri);
    choXet = thuTu.slice(viTri);
  }
  const soLanTruotTruocS8 = soLanTruot;
  const cuaSoBanDauLen = conSong.length;
  let h = hopNhatCauHoi({ ungVien: conSong, moTa: chu });
  for (let vong = 0; vong <= TRAN_TRUOT; vong += 1) {
    let truot = false;
    const suy = suyTuCauDaHoi(h.cauCoTheHoi, hopLe, daHoi);
    for (const [k, v] of suy) if (!cungCau.has(k)) cungCau.set(k, v);
    for (const c of h.cauCoTheHoi) {
      const s = hopLe.has(c.khoa) ? null : suy.get(c.khoa);
      const giaTri = hopLe.has(c.khoa) ? hopLe.get(c.khoa) : s && s.giaTri !== 'KHONG_RO' ? s.giaTri : null;
      if (giaTri == null) continue;
      if (String(giaTri) === 'CO' && nhomNhanDien(c)) daNhanDien.add(nhomNhanDien(c));
      if (!conSong.length) continue;
      const chon = mang(c.luaChon).find((o) => String(o.value) === String(giaTri));
      if (!chon) continue;
      const a = apDungTraLoi(conSong, c, giaTri);
      // Phép loại suy từ câu cùng chữ ghi khoá của câu khách ĐÃ trả lời làm dữ kiện, và ghi rõ nó được áp cho câu nào.
      if (a.biLoai.length) { conSong = a.conSong; biLoai.push(...a.biLoai.map((x) => ({ ...x, bac: 4, ...(s ? { duKien: [s.tuKhoa], cungCau: c.khoa } : {}) }))); continue; }
      if (s) continue; // câu suy ra chỉ loại trong cặp của nó, không bao giờ bác cả cửa sổ
      // apDungTraLoi không bao giờ loại sạch. Nếu lựa chọn khách chọn không giữ nhóm nào còn sống và mọi nhóm còn sống đều thuộc
      // phạm vi của câu, thì dữ kiện này bác cả cửa sổ: nhóm đúng nằm ngoài. Loại cả cửa sổ bằng chính dữ kiện đó và trượt.
      const giu = mang(chon.giu).map(String);
      const pb = mang(c.ungVienPhanBiet).map(String);
      if (conSong.every((m) => pb.includes(m) && !giu.includes(m))) {
        biLoai.push(...conSong.map((ma) => ({ ma, bac: 4, canCuCau: mang(c.canCuCau).map((x) => ({ ...x })), duKien: [c.khoa] })));
        conSong = [];
        truot = true;
        break;
      }
    }
    if (!truot || viTri >= thuTu.length || soLanTruot >= TRAN_TRUOT) break;
    if (opts.nhanDangNhom && biGatTatCa.size) {
      const sach = chonCuaSoSach(viTri);
      for (const x of sach.daBoQua) biLoai.push(loaiNhomBiGat(x.ma, x.khoaCu));
      docDau.push(...thuTu.slice(viTri, sach.posSau));
      viTri = sach.posSau;
      conSong = sach.cuaSo;
      choXet = sach.conLai;
      if (!conSong.length) break;
    } else {
      conSong = thuTu.slice(viTri, viTri + soNhom);
      viTri += conSong.length;
      docDau.push(...conSong);
      choXet = thuTu.slice(viTri);
    }
    soLanTruot += 1;
    h = hopNhatCauHoi({ ungVien: conSong, moTa: chu });
  }
  // G10: đối chiếu lựa chọn nhận dạng với kết quả của ĐƯỜNG THƯỜNG vừa chạy. Nhóm khách chọn còn sống và cửa sổ không trượt thì
  // áp lựa chọn: các nhóm còn sống khác bị loại bằng chữ của nhóm được chọn (nhóm đã bị dữ kiện khác loại giữ căn cứ của dữ kiện
  // đó). Ngược lại (nhóm đó đã bị một dữ kiện loại, trực tiếp, qua câu cùng chữ, hoặc vì cả cửa sổ bị bác) là hai dữ kiện trái
  // nhau: không áp lựa chọn, giữ kết quả của đường thường và báo lên để chuyển chuyên gia.
  if (daChon) {
    const khongTruot = soLanTruot === soLanTruotTruocS8 && cuaSoBanDauLen > 0;
    if (khongTruot && conSong.includes(daChon.nhom) && !biGatTatCa.has(daChon.nhom)) {
      biLoai.push(...conSong.filter((ma) => ma !== daChon.nhom).map((ma) => ({ ma, bac: 4, canCuCau: daChon.canCu.map((x) => ({ ...x })), duKien: [daChon.khoa] })));
      return { docDau, conSong: [daChon.nhom], biLoai, cauCoTheHoi: [], boQua: [], soLanTruot, hetThuTuDoc: viTri >= thuTu.length, choXet, nhanDang: { khoa: daChon.khoa, giaTri: daChon.giaTri, nhom: daChon.nhom }, cauNhanDangCho: null, mauThuanNhanDang: null, vuaBacNhomNhanDang: null };
    }
    mauThuanNhanDang = daChon.khoa;
  }
  // Câu để HỎI TIẾP dựng lại trên các nhóm còn sống: câu dựng cho cả cửa sổ thường không còn "tách được" sau khi vài nhóm đã bị
  // loại (ví dụ câu chiều rộng của bốn nhóm thép khi chỉ còn 72.10 và 72.12), dù nó vẫn tách được hai nhóm còn lại.
  const hoiTiep = conSong.length >= 2 ? hopNhatCauHoi({ ungVien: conSong, moTa: chu }) : { cauCoTheHoi: [] };
  // G8: bỏ khỏi danh sách hỏi (a) câu cùng chữ với một câu đã hỏi, (b) câu nhận diện về một nhóm khách đã nhận "Có" — khách đã
  // nói hàng đúng mô tả của nhóm đó, hỏi lại bằng một mô tả khác của chính nhóm đó là hỏi lặp. Hai nhóm của câu (b) cùng ở lại.
  // Câu bị bỏ không biến mất im lặng: ghi vào `boQua` kèm lý do.
  for (const [k, v] of suyTuCauDaHoi([...h.cauCoTheHoi.filter((c) => daHoi.has(c.khoa)), ...hoiTiep.cauCoTheHoi.filter((c) => !daHoi.has(c.khoa))], hopLe, daHoi)) if (!cungCau.has(k)) cungCau.set(k, v);
  const boQua = [];
  const giuLai = []; // câu chưa hỏi đã được giữ trong danh sách
  const hoiDuoc = hoiTiep.cauCoTheHoi.filter((c) => cauTachDuoc(c, conSong)).filter((c) => {
    if (daHoi.has(c.khoa)) return true; // luật dừng S7 tự xử câu đã hỏi (kể cả hỏi lại khi dữ kiện mâu thuẫn)
    if (cungCau.has(c.khoa)) { boQua.push({ khoa: c.khoa, lyDo: 'CUNG_CAU_DA_HOI', tuKhoa: cungCau.get(c.khoa).tuKhoa, doGiong: cungCau.get(c.khoa).doGiong }); return false; }
    // Kênh gọi có thể từ chối một câu (ví dụ câu dài hơn chỗ kênh hiển thị được): hàm trả lý do thì câu không vào danh sách hỏi.
    const lyDoKenh = typeof opts.locCauHoi === 'function' ? opts.locCauHoi(c, { conSong: [...conSong] }) : null; // conSong theo thứ hạng của thứ tự đọc
    if (lyDoKenh) { boQua.push({ khoa: c.khoa, lyDo: String(lyDoKenh) }); return false; }
    const x = nhomNhanDien(c);
    if (x && daNhanDien.has(x)) { boQua.push({ khoa: c.khoa, lyDo: 'DA_NHAN_DIEN_NHOM', nhom: x }); return false; }
    // (c) hai câu cùng chữ cùng nằm trong danh sách chưa hỏi: chỉ giữ câu đứng trước; khách trả lời câu đó thì câu kia được áp theo.
    const truoc = giuLai.find((g) => cungMotCau(g, c) >= NGUONG_CUNG_CAU);
    if (truoc) { boQua.push({ khoa: c.khoa, lyDo: 'CUNG_CAU_TRONG_DANH_SACH', tuKhoa: truoc.khoa }); return false; }
    giuLai.push(c);
    return true;
  });
  // Cửa sổ đã trượt vì một dữ kiện khác sau khi dựng câu nhận dạng: câu đó không còn đúng cửa sổ, không hỏi.
  if (cauNhanDangCho && (soLanTruot > soLanTruotTruocS8 || conSong.length < 1)) cauNhanDangCho = null;
  // Một dữ kiện có sẵn đã loại bớt nhóm của cửa sổ mà cửa sổ không trượt (dữ kiện bên gọi gửi kèm, hoặc câu trả lời cũ áp lên
  // cửa sổ mới sau khi khách tả thêm): câu nhận dạng chỉ được đưa các nhóm CÒN SỐNG ra cho khách chọn. Khoá câu giữ theo cả cửa
  // sổ, vì lượt sau câu trả lời được áp trước các dữ kiện khác, trên đúng cửa sổ này.
  // G14: câu xác nhận không bao giờ hạ xuống dưới hai lựa chọn nhóm. Một nhóm của câu đã bị dữ kiện trong lượt loại thì không gửi câu
  // (lượt sau tính lại nhóm đầu trên các nhóm còn đứng; nhóm khách chọn bị loại thì luật G10 báo mâu thuẫn như cũ).
  if (cauNhanDangCho && cauNhanDangCho.lyDoHoi === LY_DO_XAC_NHAN_LECH_CHUONG && cauNhanDangCho.canCuCau.some((x) => !conSong.some((m) => x.idCau === `bieu:${m}`))) cauNhanDangCho = null;
  if (cauNhanDangCho && conSong.length < cauNhanDangCho.canCuCau.length) {
    cauNhanDangCho = {
      ...cauNhanDangCho,
      ungVienPhanBiet: [...conSong, ...choXet].sort(),
      luaChon: cauNhanDangCho.luaChon.filter((o) => o.value === KHONG_MO_TA_NAO || conSong.includes(nhomCuaGiaTri(o.value))),
      canCuCau: cauNhanDangCho.canCuCau.filter((x) => conSong.some((m) => x.idCau === `bieu:${m}`)),
    };
  }
  // G14: "không mô tả nào" của câu xác nhận giữ đúng các nhóm còn sống khác của cửa sổ (sau khi áp dữ kiện S8 trong lượt) rồi tới nhóm chờ xét.
  if (cauNhanDangCho && cauNhanDangCho.lyDoHoi === LY_DO_XAC_NHAN_LECH_CHUONG) {
    const haiNhom = cauNhanDangCho.luaChon.map((o) => nhomCuaGiaTri(o.value)).filter(Boolean);
    const giuKhong = [...conSong.filter((m) => !haiNhom.includes(m)), ...choXet];
    cauNhanDangCho = { ...cauNhanDangCho, luaChon: cauNhanDangCho.luaChon.map((o) => (o.value === KHONG_MO_TA_NAO ? { ...o, giu: giuKhong } : o)) };
  }
  return { docDau, conSong, biLoai, cauCoTheHoi: hoiDuoc, boQua, soLanTruot, hetThuTuDoc: viTri >= thuTu.length, choXet, nhanDang: null, cauNhanDangCho, mauThuanNhanDang, vuaBacNhomNhanDang };
}

/**
 * Chạy một lượt. Cùng chữ ký và cùng dạng trả về với chayMotLuotHoiThoai của cầu nối S7: { soCa, loiRa, ketQuaBoDiBac }.
 *   opts.boKenh      : kênh của phễu không chạy trong lượt này (khi đo trên kho thông báo phân loại: ['K_TIEN_LE'])
 *   opts.diBacOpts   : tuỳ chọn chuyển cho bộ đi bậc
 *   opts.soNhom      : số nhóm trong cửa sổ (mặc định SO_NHOM_HOI)
 *   opts.locCauHoi   : hàm (câu) → lý do không hỏi được ở kênh đang gọi, hoặc null; câu bị từ chối ghi vào `ghepChuoi.cauBoQua`
 *   opts.nhanDangNhom: true thì bật câu nhận dạng nhóm (G10) và luật không chốt khi nhóm do khách nhận dạng (G11). Mặc định TẮT:
 *                      tắt thì mô-đun chạy y như trước (không hỏi câu nhận dạng, không đổi lối ra).
 *   opts.xacNhanLechChuong: true (chỉ khi nhanDangNhom bật, G14, mặc định TẮT) thì khách chọn nhóm khác chương với nhóm đứng đầu cửa sổ
 *                      sẽ được hỏi lại một câu nhận dạng hai lựa chọn trước khi máy đi theo.
 *   opts.xacNhanMotNhom: true (chỉ khi nhanDangNhom bật) thì cửa sổ 1 nhóm duy nhất cũng hỏi câu nhận dạng và không CHOT khi nhóm chưa xác nhận (Việc C #3116).
 *   opts.tuTraLoiThongSo: true (T2 #3127, mặc định TẮT) thì trước khi dừng hỏi sẽ thử tự trả lời câu hỏi thông số/tình trạng/CAS từ chữ khách đã nêu, ghi bằng chứng MAY_SUY không tốn lượt hỏi.
 */
const TRAN_TU_TRA_LOI_THONG_SO = 6;
async function chayVoiTuTraLoiThongSo(soCaGoc, opts) {
  // Nap muon de khi tat co (#3127 T2) duong khach khong tai bang tu vung/don vi vao bo nho.
  const { chonLuaChonTheoThongSo } = require('./trich-thong-so');
  let hienTai = soCaGoc;
  let kq = await chayLuot(hienTai, opts);
  const daTuTraLoi = [];
  const khoaDaThu = new Set();
  for (let buoc = 0; buoc < TRAN_TU_TRA_LOI_THONG_SO; buoc += 1) {
    if (!kq || !kq.loiRa || kq.loiRa.loai !== 'DUNG_HOI') break;
    const cauHoi = Array.isArray(kq.loiRa.cauHoi) ? kq.loiRa.cauHoi : [];
    if (!cauHoi.length) break;
    const vanBanKhach = (kq.soCa?.vanBanKhach || [])
      .filter((v) => v && v.vai === 'KHACH' && (!Array.isArray(v.traLoiCho) || !v.traLoiCho.length || v.traLoiCho.every((k) => k === KHOA_HOI_MO_BUOC_0)))
      .map((v) => String(v.chu || ''));
    if (!vanBanKhach.length) break;
    const daCo = new Set((kq.soCa?.duKien || []).filter((d) => d && d.hopLe === true && d.giaTri !== 'KHONG_RO').map((d) => d.khoa));
    const moi = [];
    for (const q of cauHoi) {
      if (!q || !q.khoa || khoaDaThu.has(q.khoa) || daCo.has(q.khoa)) continue;
      khoaDaThu.add(q.khoa);
      const chon = chonLuaChonTheoThongSo(q, vanBanKhach);
      if (!chon || !chon.trich) continue;
      const bangChung = { loai: 'MAY_SUY', quyTac: chon.quyTac || 'T2_TRICH_THONG_SO', trich: chon.trich };
      if (!kiemBangChung(kq.soCa, { khoa: q.khoa, giaTri: chon.giaTri, bangChung }).hopLe) continue;
      moi.push({ khoa: q.khoa, giaTri: chon.giaTri, bangChung, hopLe: true, tuDongThongSo: true });
      daTuTraLoi.push({ khoa: q.khoa, giaTri: chon.giaTri, truc: chon.truc, trich: chon.trich });
    }
    if (!moi.length) break;
    hienTai = sao(kq.soCa);
    hienTai.duKien.push(...moi);
    kq = await chayLuot(hienTai, opts);
  }
  const tatCa = [...(soCaGoc?.ghepChuoi?.tuDongThongSo?.cau || []), ...daTuTraLoi];
  if (tatCa.length && kq && kq.soCa && kq.soCa.ghepChuoi) {
    kq.soCa.ghepChuoi.tuDongThongSo = { soLuotTietKiem: tatCa.length, cau: tatCa };
  }
  return kq;
}

async function chayMotLuotGhepChuoi(soCa, opts = {}) {
  const kq = opts.tuTraLoiThongSo ? await chayVoiTuTraLoiThongSo(soCa, opts) : await chayLuot(soCa, opts);
  return opts.nhanDangNhom ? haChotKhiKhachNhanDang(kq, opts) : kq;
}

/**
 * G14: chữ khách đưa vào bộ đi bậc (moTaThem) gồm cả lời trả lời câu nhận dạng, tức chữ nhãn của nhóm khách chọn. Hỏi lại câu xác
 * nhận làm chữ đó lặp hai lần (đẩy điểm sang nút khác, ca 84145930 của thước đo), và khi khách đổi nhóm thì chữ của nhóm cũ vẫn còn.
 * Bản sao cho bộ đi bậc chỉ giữ mỗi lời trả lời nhận dạng một lần và bỏ lời trả lời chỉ tới nhóm khác nhóm đang đi. Sổ ca gốc giữ nguyên.
 */
function locLoiNhanDangChoDiBac(soCa, nhomDangDi, hopLe) {
  const daThay = new Set();
  const vb = mang(soCa && soCa.vanBanKhach).filter((v) => {
    const khoa = mang(v && v.traLoiCho).map(String);
    if (!khoa.length || !khoa.every(laKhoaNhanDang)) return true;
    if (khoa.some((k) => { const n = nhomCuaGiaTri(hopLe.get(k)); return n && n !== nhomDangDi; })) return false;
    const chu = String(v.chu || '').trim();
    if (daThay.has(chu)) return false;
    daThay.add(chu);
    return true;
  });
  if (vb.length === mang(soCa && soCa.vanBanKhach).length) return soCa;
  return { ...soCa, vanBanKhach: vb };
}

/**
 * Ghi câu nhận dạng sắp hỏi vào sổ ca. Câu xác nhận G14 còn được đánh dấu miễn tính lượt (`ghepChuoi.mienLuotXacNhan`): đo #3057
 * cho thấy tính nó vào trần lượt làm 60 ca khách trả lời đúng hết lượt trước khi xuống 8 số. hoi-thoai.js nhanTraLoi đọc dấu này.
 */
function ghiHoiNhanDang(moi, cau) {
  moi.ghepChuoi.hoiNhanDang = cau.khoa;
  if (cau.lyDoHoi === LY_DO_XAC_NHAN_LECH_CHUONG) moi.ghepChuoi.mienLuotXacNhan = cau.khoa;
}

/** Các câu trả lời nhận dạng nhóm đứng được trong sổ ca: [{ khoa, giaTri, nhom }]; `nhom` là null khi khách nói "không mô tả nào". */
function traLoiNhanDang(soCa) {
  const { hopLe } = rutDuKienHopLe(soCa);
  return [...hopLe.entries()].filter(([k, v]) => laKhoaNhanDang(k) && (nhomCuaGiaTri(v) || String(v) === KHONG_MO_TA_NAO)).map(([k, v]) => ({ khoa: k, giaTri: String(v), nhom: nhomCuaGiaTri(v) }));
}

/**
 * G11 & G12. Ca có câu trả lời nhận dạng nhóm đứng được HOẶC đã qua câu hỏi mở Bước 0 (G12) mà lối ra là CHOT: hạ thành CO_DIEU_KIEN
 * một dòng, điều kiện là hàng đúng mô tả của nhóm chứa mã đó. Câu trả lời "không mô tả nào" và câu trả lời câu mở Bước 0 đều tính:
 * nhóm được chọn hoặc đi tới vẫn dựa trên lời khách bổ sung, chưa có bằng chứng độc lập. Khách đã chọn một nhóm (hoặc gạt nhóm đó
 * bằng "không mô tả nào") mà mã chốt trái ngược là hai nguồn trái nhau, chuyển chuyên gia. Không sửa đầu vào.
 */
function haChotKhiKhachNhanDang(kq, opts = {}) {
  if (!kq || !kq.loiRa || kq.loiRa.loai !== 'CHOT') return kq;
  const { hopLe } = rutDuKienHopLe(kq.soCa);
  const traLoi = traLoiNhanDang(kq.soCa);
  const coCauMo = hopLe.has(KHOA_HOI_MO_BUOC_0);
  const batXacNhanMotNhom = Boolean(opts && opts.nhanDangNhom && opts.xacNhanMotNhom);
  if (!traLoi.length && !coCauMo && !batXacNhanMotNhom) return kq;
  const maChot = String(kq.loiRa.maChot || '');
  const ma4 = maChot.slice(0, 4);
  const biBacCayBieu = opts && opts.nhanDangNhom && opts.loiThoatCayBieu ? nhomBiBacCayBieuMap(kq.soCa, hopLe) : new Map();
  const biGat = new Map([...biBacCayBieu.entries(), ...nhomBiKhachGatMap(kq.soCa, hopLe).entries()]);
  // G14: nhóm khách từng chọn rồi gạt ở câu xác nhận ("không mô tả nào") không còn là lựa chọn của khách.
  const boChon = opts && opts.nhanDangNhom && opts.xacNhanLechChuong ? biGat : biBacCayBieu;
  const daChon = traLoi.filter((x) => x.nhom && !boChon.has(x.nhom));
  let nd = null;
  if (biGat.has(ma4)) {
    nd = null;
  } else if (daChon.length) {
    nd = daChon.find((x) => maChot.startsWith(x.nhom)) || null;
  } else if (traLoi.length) {
    nd = { ...traLoi.at(-1), nhom: ma4 };
  } else if (coCauMo) {
    nd = { khoa: KHOA_HOI_MO_BUOC_0, giaTri: String(hopLe.get(KHOA_HOI_MO_BUOC_0)), nhom: ma4 };
  } else {
    nd = { khoa: `nhanDangNhom:${ma4}`, giaTri: `NHOM_${ma4}`, nhom: ma4 };
  }
  const soMoi = sao(kq.soCa);
  if (soMoi.ghepChuoi) soMoi.ghepChuoi.haChot = nd ? 'NHOM_DO_KHACH_NHAN_DANG' : 'MAU_THUAN_NHAN_DANG_NHOM';
  if (!nd) return { ...kq, soCa: soMoi, loiRa: { loai: 'CHUYEN_GIA', lyDo: 'MAU_THUAN_NHAN_DANG_NHOM' } };
  const t = chuNhom(nd.nhom);
  return {
    ...kq,
    soCa: soMoi,
    loiRa: {
      loai: 'CO_DIEU_KIEN',
      lyDo: 'NHOM_DO_KHACH_NHAN_DANG',
      goiYTiepTheo: { ...GOI_Y_CHUYEN_GIA },
      dapAnDieuKien: [{ neu: [{ khoa: nd.khoa, giaTri: nd.giaTri, dienGiai: t }], ma: maChot, canCuCau: [{ idCau: `bieu:${nd.nhom}`, nguon: `bieu:${nd.nhom}`, trich: t }] }],
      cauChuyenVai: [],
    },
  };
}

/** G12: quyết định có hỏi câu mở Bước 0 trong lượt này không, trả câu hỏi mở (giữ nguyên văn Bước 0) hoặc null. */
function chonCauHoiMoBuoc0(soCa, opts, b4) {
  if (!opts.nhanDangNhom || !opts.hoiMoBuoc0) return null;
  if (soCa && soCa.loiDongCo) return null;
  const lh = (soCa && soCa.luotHoi) || {};
  const daHoi = Number(lh.daHoi) || 0;
  const tranLuot = Number(lh.tranLuot) || TRAN_LUOT_HOI;
  if (daHoi >= tranLuot) return null;
  const cauDaHoi = mang(lh.cauDaHoi).map(String);
  if (cauDaHoi.includes(KHOA_HOI_MO_BUOC_0)) return null;
  const { hopLe, mauThuan } = rutDuKienHopLe(soCa);
  if (mauThuan.size || (b4 && b4.mauThuanNhanDang)) return null;
  const biBacCayBieu = opts.loiThoatCayBieu ? nhomBiBacCayBieuMap(soCa, hopLe) : new Map();
  const boChon = opts.xacNhanLechChuong ? new Map([...biBacCayBieu.entries(), ...nhomBiKhachGatMap(soCa, hopLe).entries()]) : biBacCayBieu;
  if (traLoiNhanDang(soCa).some((x) => x.nhom && !boChon.has(x.nhom))) return null;

  const cauNhanDangDaHoi = cauDaHoi.filter(laKhoaNhanDang);
  const dangMoDau = cauNhanDangDaHoi.length === 0;
  const phuongAnB = Boolean(opts.hoiMoNgayKhiKhongNghia) && dangMoDau && laMoDauKhongNghia(soCa && soCa.vanBanKhach && soCa.vanBanKhach[0] && soCa.vanBanKhach[0].chu);
  const cauKhongRo = mang(lh.cauKhongRo).map(String);
  const khoaDau = cauNhanDangDaHoi.length === 1 ? cauNhanDangDaHoi[0] : null;
  const phuongAnA = Boolean(khoaDau) && (cauKhongRo.includes(khoaDau) || hopLe.get(khoaDau) === KHONG_MO_TA_NAO || (opts.loiThoatCayBieu && b4 && b4.vuaBacNhomNhanDang && (!b4.conSong || !b4.conSong.length || b4.soLanTruot >= 1)));
  if (!phuongAnA && !phuongAnB) return null;

  return layCauHoiMoBuoc0(chuCuaKhach(soCa), opts);
}

/**
 * Tuỳ chọn cho bộ đi bậc, kèm điều Bước 0 đã hiểu. Thứ tự đọc tìm nhóm bằng hieuHangBuoc0 (đọc được tên tiếng Trung qua từ điển
 * Bước 0), còn bộ đi bậc ở chặng 6 và 8 số định danh lại từ đầu bằng chuanHoaB0, không có từ điển đó: câu tiếng Trung đã ra đúng
 * nhóm vẫn bị dừng ở THIEU_DU_KIEN_B0 (đo 22/12/2026: 12 trên 12 ca). Ở đây chỉ khi chuanHoaB0 báo thiếu dữ kiện mới lấy kết quả
 * của hieuHangBuoc0, và chỉ khi nó cho phép tìm ứng viên; mọi ca chuanHoaB0 đã đọc được (và ca tên trái với model) giữ nguyên.
 */
function diBacOptsKemBuoc0(opts) {
  const goc = opts.diBacOpts || {};
  if (typeof goc.chuanHoaB0 === 'function' || goc.dungB0 === false) return goc;
  const hieuHang = opts.hieuHangBuoc0 || hieuHangBuoc0;
  return {
    ...goc,
    chuanHoaB0: (dauVao) => {
      const s1 = chuanHoaB0(dauVao);
      if (s1.trangThaiB0 !== TRANG_THAI_B0.THIEU_DU_KIEN_B0) return s1;
      const b0 = hieuHang(dauVao);
      return b0 && b0.choPhepTimUngVien ? b0 : s1;
    },
  };
}

async function chayLuot(soCa, opts = {}) {
  const diBacOpts = diBacOptsKemBuoc0(opts);
  const batXacNhanMotNhom = Boolean(opts.nhanDangNhom && opts.xacNhanMotNhom);
  const batLoiThoatCayBieu = Boolean(opts.nhanDangNhom && opts.loiThoatCayBieu);
  const batTienLeLechThanhDieuKien = Boolean(opts.tienLeLechThanhDieuKien);
  // 0. Bộ đi bậc tự đi. Chốt được thì dùng luôn, trừ khi nhóm đó đã bị khách nhận dạng/gạt ở G10/G12/G13 (hoặc xacNhanMotNhom chưa xác nhận).
  const tuDau = await chayMotLuotHoiThoai(soCa, { diBacOpts, tienLeLechThanhDieuKien: batTienLeLechThanhDieuKien });
  const chotTuDau = Boolean(tuDau.loiRa && tuDau.loiRa.loai === 'CHOT');
  const { hopLe } = rutDuKienHopLe(soCa);
  const biBacCayBieu = batLoiThoatCayBieu ? nhomBiBacCayBieuMap(soCa, hopLe) : new Map();
  const biGat = opts.nhanDangNhom ? new Map([...biBacCayBieu.entries(), ...nhomBiKhachGatMap(soCa, hopLe).entries()]) : new Map();
  const ma4TuDau = chotTuDau ? String(tuDau.loiRa.maChot || '').slice(0, 4) : '';
  const boChonTuDau = opts.nhanDangNhom && opts.xacNhanLechChuong ? biGat : biBacCayBieu;
  const daXacNhanTuDau = opts.nhanDangNhom ? traLoiNhanDang(soCa).some((x) => x.nhom && !boChonTuDau.has(x.nhom)) : false;
  const choBacNhom = chotTuDau && Boolean(opts.nhanDangNhom) && (daXacNhanTuDau || biGat.has(ma4TuDau) || batXacNhanMotNhom);
  const traTuDau = () => { tuDau.soCa.ghepChuoi = { phienBan: PHIEN_BAN, chang: 'BO_DI_BAC_CHOT', docDau: [] }; return tuDau; };
  if (chotTuDau && !choBacNhom) return traTuDau();

  let b4 = null;
  let loiBac4 = null;
  try { b4 = await bacNhom(soCa, opts); } catch (e) { loiBac4 = String((e && e.message) || e).slice(0, 200); }
  // Thứ tự đọc rỗng hoặc bậc 4 lỗi: ở phương án (b) G12 vẫn có thể hỏi mở ở lượt đầu khi mở đầu vô nghĩa; ngược lại giữ kết quả cầu nối S7.
  if (choBacNhom && !b4) return traTuDau();
  if (!b4) {
    const cauMoDau = chonCauHoiMoBuoc0(soCa, opts, null);
    if (cauMoDau) {
      const moi = sao(soCa);
      moi.trangThaiBoDiBac = 'DUNG_HOI';
      moi.ungVien = { bac: 4, conSong: [], biLoai: [] };
      moi.cauCoTheHoi = [];
      moi.vet = [];
      moi.bacDaChungMinh = null;
      moi.ghepChuoi = { phienBan: PHIEN_BAN, chang: 'BO_DI_BAC_TU_DAU', docDau: [], hoiMoBuoc0: cauMoDau.khoa, ...(opts.nhanDangNhom && opts.hoiMoBuoc0 && opts.mienLuotHoiMo ? { mienLuotHoiMo: true } : {}), ...(loiBac4 ? { loiBac4 } : {}) };
      return { soCa: moi, loiRa: { loai: 'DUNG_HOI', cauHoi: [cauMoDau] }, ketQuaBoDiBac: tuDau.ketQuaBoDiBac };
    }
    tuDau.soCa.ghepChuoi = { phienBan: PHIEN_BAN, chang: 'BO_DI_BAC_TU_DAU', docDau: [], ...(loiBac4 ? { loiBac4 } : {}) };
    return tuDau;
  }
  const ghi = { phienBan: PHIEN_BAN, docDau: b4.docDau, conSongBac4: b4.conSong, soCauBac4: b4.cauCoTheHoi.length, soLanTruot: b4.soLanTruot, ...(b4.boQua.length ? { cauBoQua: b4.boQua.slice(0, 20) } : {}), ...(opts.nhanDangNhom ? { choXet: b4.choXet } : {}) };

  // Sổ ca của chặng bậc 4 (còn từ hai nhóm, hết ứng viên, hoặc có mâu thuẫn nhận dạng).
  const soCaBac4 = () => {
    const moi = sao(soCa);
    delete moi.loiDongCo;
    moi.trangThaiBoDiBac = 'DUNG_HOI';
    moi.ungVien = { bac: 4, conSong: b4.conSong, biLoai: b4.biLoai };
    moi.cauCoTheHoi = b4.cauCoTheHoi;
    moi.vet = [];
    moi.bacDaChungMinh = null;
    moi.ghepChuoi = { ...ghi, chang: b4.conSong.length ? 'BAC_4' : 'HET_UNG_VIEN' };
    return moi;
  };
  // G10: nhóm khách chọn ở câu nhận dạng trái với một dữ kiện đứng được khác. Không bên nào được tin hơn: chuyển chuyên gia. Xét
  // TRƯỚC mọi nhánh khác, kể cả khi bộ đi bậc đã tự chốt ở bước 0 nhờ các dữ kiện khách trả lời sau khi chọn nhóm.
  if (b4.mauThuanNhanDang) {
    const moi = soCaBac4();
    moi.ghepChuoi.mauThuanNhanDang = b4.mauThuanNhanDang;
    return { soCa: moi, loiRa: { loai: 'CHUYEN_GIA', lyDo: 'MAU_THUAN_NHAN_DANG_NHOM' }, ketQuaBoDiBac: null };
  }
  // G13: khách vừa bác nhóm đã chọn ở câu cây biểu bằng "Không mục nào đúng với hàng của tôi" mà hết lượt hoặc hết nhóm: chuyển chuyên gia với lý do riêng.
  const lhCheck = (soCa && soCa.luotHoi) || {};
  const hetLuotCheck = (Number(lhCheck.daHoi) || 0) >= (Number(lhCheck.tranLuot) || TRAN_LUOT_HOI);
  if (batLoiThoatCayBieu && b4.vuaBacNhomNhanDang && (hetLuotCheck || !b4.conSong.length)) {
    const moi = soCaBac4();
    moi.ghepChuoi.bacNhomNhanDang = b4.vuaBacNhomNhanDang;
    return { soCa: moi, loiRa: { loai: 'CHUYEN_GIA', lyDo: LY_DO_BAC_NHOM_NHAN_DANG }, ketQuaBoDiBac: null };
  }
  if (choBacNhom && !b4.nhanDang) {
    const lh0 = (soCa && soCa.luotHoi) || {};
    if (batXacNhanMotNhom && b4.cauNhanDangCho && (Number(lh0.daHoi) || 0) < (Number(lh0.tranLuot) || TRAN_LUOT_HOI)) {
      const moiNd = soCaBac4();
      ghiHoiNhanDang(moiNd, b4.cauNhanDangCho);
      return { soCa: moiNd, loiRa: { loai: 'DUNG_HOI', cauHoi: [sao(b4.cauNhanDangCho)] }, ketQuaBoDiBac: null };
    }
    const cauMo = chonCauHoiMoBuoc0(soCa, opts, b4);
    if (!cauMo) return traTuDau();
    const moi = soCaBac4();
    moi.ghepChuoi.hoiMoBuoc0 = cauMo.khoa;
    if (opts.nhanDangNhom && opts.hoiMoBuoc0 && opts.mienLuotHoiMo) moi.ghepChuoi.mienLuotHoiMo = true;
    return { soCa: moi, loiRa: { loai: 'DUNG_HOI', cauHoi: [cauMo] }, ketQuaBoDiBac: null };
  }

  // G12: câu hỏi mở Bước 0 đi một mình và được xét trước cả trường hợp còn 1 nhóm chờ xét sau khi khách gạt cửa sổ đầu.
  const cauMo = chonCauHoiMoBuoc0(soCa, opts, b4);
  if (cauMo) {
    const moi = soCaBac4();
    moi.ghepChuoi.hoiMoBuoc0 = cauMo.khoa;
    if (opts.nhanDangNhom && opts.hoiMoBuoc0 && opts.mienLuotHoiMo) moi.ghepChuoi.mienLuotHoiMo = true;
    return { soCa: moi, loiRa: { loai: 'DUNG_HOI', cauHoi: [cauMo] }, ketQuaBoDiBac: null };
  }

  // Việc C (#3116): khi xacNhanMotNhom bật (hoặc vừa bác nhóm theo G13), kể cả còn đúng 1 nhóm (chưa hỏi nhận dạng) vẫn phải hỏi câu nhận dạng trước khi sang BAC_6_8.
  if ((batXacNhanMotNhom || Boolean(b4.vuaBacNhomNhanDang)) && b4.conSong.length === 1 && b4.cauNhanDangCho) {
    const moi1 = soCaBac4();
    const lr1 = quyetLoiRa(moi1);
    const lh1 = moi1.luotHoi || {};
    if (lr1.loai === 'CHUYEN_GIA' && lr1.lyDo === 'CHUA_DU_CAN_CU' && (Number(lh1.daHoi) || 0) < (Number(lh1.tranLuot) || TRAN_LUOT_HOI)) {
      ghiHoiNhanDang(moi1, b4.cauNhanDangCho);
      return { soCa: moi1, loiRa: { loai: 'DUNG_HOI', cauHoi: [sao(b4.cauNhanDangCho)] }, ketQuaBoDiBac: null };
    }
  }

  // Còn đúng một nhóm sau khi áp dữ kiện: bộ đi bậc đi tiếp từ nhóm đó (T2). Phễu của bộ đi bậc không chạy lại.
  if (b4.conSong.length === 1) {
    const choLoiThoat = batLoiThoatCayBieu && b4.nhanDang && b4.nhanDang.nhom === b4.conSong[0] && !daTraLoiCayBieuDuoiNhom(soCa, b4.conSong[0], hopLe);
    const soCaDiBac = opts.nhanDangNhom && opts.xacNhanLechChuong ? locLoiNhanDangChoDiBac(soCa, b4.conSong[0], hopLe) : soCa;
    const kq = await chayMotLuotHoiThoai(soCaDiBac, {
      dauVaoBoSung: { nhom4DauVao: b4.conSong[0] },
      diBacOpts: { ...diBacOpts, dungPheu7Kenh: false, ...(choLoiThoat ? { loiThoatCayBieu: true } : {}) },
      tienLeLechThanhDieuKien: batTienLeLechThanhDieuKien,
    });
    // Các nhóm đã bị loại ở bậc 4 vẫn phải nằm trong sổ ca kèm căn cứ (mỗi mục ghi `bac: 4`), để luật dừng S7 (R4) kiểm được.
    // Bản ghi của bậc 4 (có căn cứ, khoá dữ kiện và `bac: 4`) thay cho bản ghi cùng mã mà cầu nối tự suy.
    if (soCaDiBac !== soCa && kq.soCa) kq.soCa.vanBanKhach = sao(mang(soCa.vanBanKhach));
    const maBac4 = new Set(b4.biLoai.map((x) => String(x.ma)));
    if (kq.soCa.ungVien) kq.soCa.ungVien.biLoai = [...mang(kq.soCa.ungVien.biLoai).filter((x) => !maBac4.has(String(x.ma))), ...b4.biLoai];
    kq.soCa.ghepChuoi = { ...ghi, chang: 'BAC_6_8', nhom4: b4.conSong[0], coLapBang: b4.nhanDang ? 'KHACH_NHAN_DANG' : b4.docDau.length === 1 ? 'CHI_MOT_NHOM_DOC_DAU' : 'LOAI_TRU_TRONG_NHOM_DOC_DAU' };
    return { ...kq, loiRa: quyetLoiRa(kq.soCa) };
  }

  // Còn từ hai nhóm: luật dừng S7 quyết hỏi tiếp hay trả lời có điều kiện.
  // Không còn nhóm nào (mọi cửa sổ đều bị dữ kiện bác, thứ tự đọc đã hết): luật dừng S7 chuyển chuyên gia vì hết ứng viên.
  const moi = soCaBac4();
  const loiRa = quyetLoiRa(moi);
  // G10: câu nhận dạng của cửa sổ hiện tại chưa hỏi thì hỏi nó trước, một mình. Luật dừng S7 vẫn có tiếng nói trước: lỗi kỹ thuật,
  // dữ kiện trái nhau và hết ứng viên (THU_LAI, CHUYEN_GIA) giữ nguyên; trần lượt hỏi của S7 vẫn áp.
  const lh = moi.luotHoi || {};
  if (b4.cauNhanDangCho && ['DUNG_HOI', 'CO_DIEU_KIEN'].includes(loiRa.loai) && (Number(lh.daHoi) || 0) < (Number(lh.tranLuot) || TRAN_LUOT_HOI)) {
    ghiHoiNhanDang(moi, b4.cauNhanDangCho);
    return { soCa: moi, loiRa: { loai: 'DUNG_HOI', cauHoi: [sao(b4.cauNhanDangCho)] }, ketQuaBoDiBac: null };
  }
  return { soCa: moi, loiRa, ketQuaBoDiBac: null };
}

module.exports = { PHIEN_BAN, SO_NHOM_HOI, TRAN_TRUOT, NGUONG_CUNG_CAU, KHOA_HOI_MO_BUOC_0, NGUON_HOI_MO_BUOC_0, LY_DO_BAC_NHOM_NHAN_DANG, LY_DO_XAC_NHAN_LECH_CHUONG, chuCuaKhach, laMoDauKhongNghia, doGiongChu, nhomNhanDien, cungMotCau, suyTuCauDaHoi, bacNhom, haChotKhiKhachNhanDang, chayMotLuotGhepChuoi };
